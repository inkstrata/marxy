// Where a file's new bytes differ from the ones a reader last saw, as places to go to: runs of lines that were changed,
// added or taken out, each with the bytes it stands at in the new file. No DOM, no Node built-ins.
//
// What the two sides share at their start and their end is walked over as bytes and never split, so a small change in a big
// file costs one comparison of its bytes and a diff of a few lines. Lines are compared without their endings: a file
// whose line endings changed reads the same, and says so (`spacing`) instead of naming every line. No text is made of the
// bytes: each line is known by a number, so a file that is all one line costs no more than one of many, whatever its
// encoding, broken UTF-8 included.

import { budget } from '../util/budget.ts';
import { lineUp, type LineUpOptions } from './lines.ts';

export interface ChangedPlace {
  /** The bytes of the new file the place stands at; for lines taken out, the point they stood at (`start === end`). */
  readonly start: number;
  readonly end: number;
  readonly kind: 'changed' | 'added' | 'removed';
  /** Lines of the new file in the place, and lines of the old one it replaces; blank ones are not counted. */
  readonly added: number;
  readonly removed: number;
}

export interface ChangedPlaces {
  /** In the new file's order. Changes with nothing but blank lines between them are one place. */
  readonly places: readonly ChangedPlace[];
  /** Nearly nothing of the old file is left, so naming places says nothing: the file was replaced. */
  readonly whole: boolean;
  /** The bytes differ, and only in line endings or blank lines: nothing to read has changed. */
  readonly spacing: boolean;
  /** False when the diff's budget ran out: the places are all there, and some take in lines that are as they were. */
  readonly exact: boolean;
  /** The new file is the old one with lines after it: a log that grew. */
  readonly grew: boolean;
}

/** More lines than a compared page takes (`DEFAULT_MAX_LINES`): nothing is drawn from them, and their shared ends are gone already. */
const MAX_LINES = 200_000;
/** What looking past lines that only seem to be the same may cost, in places looked at and bytes compared. */
const MAX_LOOKS = 4_000_000;
const MAX_MS = 400;

const LF = 10;
const CR = 13;
const SPACE = 32;
const TAB = 9;

/** Under this many lines a file is too short to call replaced: its places are few enough to look at. */
const WHOLE_FROM = 12;
/** A file is replaced when fewer than one line in this many is left of it. */
const WHOLE_KEPT = 10;

/** A byte inside a UTF-8 character, not its first. */
const continues = (b: number | undefined): boolean => b !== undefined && (b & 0xc0) === 0x80;
const blankByte = (b: number | undefined): boolean => b === LF || b === CR || b === SPACE || b === TAB;
/** A byte that leaves its line blank: the ones above, and the vertical tab, form feed and Latin-1's no-break space. */
const emptyByte = (b: number | undefined): boolean => blankByte(b) || b === 0x0b || b === 0x0c || b === 0xa0;
/** Whether a line starts at `i`: after LF, or after a CR that is not the first half of a CRLF. */
const lineStart = (bytes: Uint8Array, i: number): boolean => i === 0 || bytes[i - 1] === LF || (bytes[i - 1] === CR && bytes[i] !== LF);

/** How many bytes the two share at the start. */
function sharedStart(a: Uint8Array, b: Uint8Array): number {
  const limit = Math.min(a.length, b.length);
  let i = 0;
  while (i < limit && a[i] === b[i]) i++;
  return i;
}

/** How many bytes the two share at the end, past `from` (a line's start in both), cut to whole lines of both. */
function sharedEnd(a: Uint8Array, b: Uint8Array, from: number): number {
  const limit = Math.min(a.length, b.length) - from;
  let n = 0;
  while (n < limit && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  while (n > 0 && !(lineStart(a, a.length - n) && lineStart(b, b.length - n))) n--;
  return n;
}

interface Lines {
  /** The byte of the file each line starts at, and the end of the last. */
  readonly starts: number[];
  /** Each line's number: the same one for lines alike but for their endings, on either side. */
  readonly ids: Int32Array;
}

/** Numbers the lines of both sides as they are read, by their bytes. */
class LineNumbers {
  /** By a line's number: where its bytes stand first, and whether there is nothing on it. */
  private readonly first: { readonly bytes: Uint8Array; readonly from: number; readonly to: number; readonly sum: number }[] = [];
  readonly blank: boolean[] = [];
  /** By where a line's sum puts it, or the next free place: its number and one, 0 for none. Never more than half full. */
  private readonly table: Int32Array;
  /** A file can be made so that its lines all look the same by their sums; past this each is given a number of its own. */
  readonly looks = budget(MAX_LOOKS);

  /** The number given last. */
  private latest = -1;

  /** `most`: how many bytes the lines of both sides have, and so how many lines there can be. */
  constructor(most: number) {
    this.table = new Int32Array(2 ** Math.ceil(Math.log2(2 * Math.min(most, 2 * MAX_LINES) + 1)));
  }

  /** The lines of `bytes[from, to)`, or null when there are more than MAX_LINES. */
  read(bytes: Uint8Array, from: number, to: number): Lines | null {
    const starts: number[] = [];
    const ids: number[] = [];
    let i = from;
    while (i < to) {
      if (starts.length === MAX_LINES) return null;
      const start = i;
      let sum = 0;
      let c = 0;
      while (i < to && (c = bytes[i]!) !== LF && c !== CR) {
        sum = Math.imul(sum ^ c, 0x01000193);
        i++;
      }
      starts.push(start);
      ids.push(this.numberOf(bytes, start, i, sum));
      if (i < to) i += c === CR && bytes[i + 1] === LF ? 2 : 1;
    }
    starts.push(to);
    return { starts, ids: Int32Array.from(ids) };
  }

  private numberOf(bytes: Uint8Array, from: number, to: number, sum: number): number {
    // The line after one both sides have is mostly the next one of both, and is found without a look elsewhere.
    const next = this.latest + 1;
    if (next < this.first.length && this.alike(next, bytes, from, to, sum) < 0) return (this.latest = next);
    const last = this.table.length - 1;
    let at = (sum ^ (sum >>> 15)) & last;
    for (let known: number; (known = this.table[at]! - 1) >= 0; at = (at + 1) & last) {
      const same = this.alike(known, bytes, from, to, sum);
      if (same < 0) return (this.latest = known);
      if (!this.looks.take(1 + same)) break;
    }
    let ink = from;
    while (ink < to && emptyByte(bytes[ink])) ink++;
    this.first.push({ bytes, from, to, sum });
    this.blank.push(ink === to);
    this.latest = this.first.length - 1;
    if (this.table[at] === 0) this.table[at] = this.first.length;
    return this.latest;
  }

  /** -1 when line `known` is `bytes[from, to)`, else how many bytes were compared to tell. */
  private alike(known: number, bytes: Uint8Array, from: number, to: number, sum: number): number {
    const line = this.first[known]!;
    if (line.sum !== sum || line.to - line.from !== to - from) return 0;
    const by = line.from - from;
    let i = from;
    while (i < to && bytes[i] === line.bytes[i + by]) i++;
    return i === to ? -1 : i - from;
  }
}

/** Whether fewer than one line in `WHOLE_KEPT` of either is in the other, wherever it stands; short files are not asked. */
function replaced(a: Int32Array, b: Int32Array, blank: readonly boolean[]): boolean {
  const had = new Int32Array(blank.length);
  let old = 0;
  for (const id of a) {
    if (blank[id]) continue;
    old++;
    had[id]!++;
  }
  let now = 0;
  let kept = 0;
  for (const id of b) {
    if (blank[id]) continue;
    now++;
    if (had[id] === 0) continue;
    kept++;
    had[id]!--;
  }
  return now > 0 && old > 0 && Math.max(old, now) >= WHOLE_FROM && kept * WHOLE_KEPT < Math.max(old, now);
}

/**
 * The places where `after` differs from `before`, or null when what lies between their shared ends is over MAX_LINES.
 * Equal bytes give no places.
 */
export function changedPlaces(before: Uint8Array, after: Uint8Array, opts: LineUpOptions = {}): ChangedPlaces | null {
  const now = opts.now ?? Date.now;
  const until = now() + (opts.maxMs ?? MAX_MS);
  const alike = sharedStart(before, after);
  let head = alike;
  while (head > 0 && !(lineStart(before, head) && lineStart(after, head))) head--;
  // One file is the start of the other: what is past it was put at the end or cut from it, though a last line that has no
  // ending may stand at the end of both.
  const longer = before.length !== after.length && alike === Math.min(before.length, after.length);
  const tail = longer ? 0 : sharedEnd(before, after, head);
  const numbers = new LineNumbers(before.length + after.length - 2 * (head + tail));
  const a = numbers.read(before, head, before.length - tail);
  const b = a && numbers.read(after, head, after.length - tail);
  if (!a || !b) return null;
  const { blank } = numbers;
  const diff = lineUp(a.ids, b.ids, blank.length, { ...opts, maxMs: until - now() });

  /** How many of the lines have something on them. */
  const count = (ids: Int32Array, from: number, to: number): number => {
    let n = 0;
    for (let i = from; i < to; i++) if (!blank[ids[i]!]) n++;
    return n;
  };
  /** Runs of changed lines, as line ranges on both sides. */
  const runs: { a0: number; a1: number; b0: number; b1: number }[] = [];
  let lastKept = Number.POSITIVE_INFINITY;
  for (const op of diff.runs) {
    if (op.kind === 'equal') {
      lastKept = count(b.ids, op.bStart, op.bEnd);
      continue;
    }
    const run = runs[runs.length - 1];
    if (run && (lastKept === 0 || (run.a1 === op.aStart && run.b1 === op.bStart))) {
      run.a1 = op.aEnd;
      run.b1 = op.bEnd;
    } else runs.push({ a0: op.aStart, a1: op.aEnd, b0: op.bStart, b1: op.bEnd });
    lastKept = Number.POSITIVE_INFINITY;
  }

  const places: ChangedPlace[] = [];
  for (const run of runs) {
    const gone = count(a.ids, run.a0, run.a1);
    const come = count(b.ids, run.b0, run.b1);
    if (gone === 0 && come === 0) continue;
    let start = b.starts[run.b0]!;
    let end = b.starts[run.b1]!;
    if (come === 0) {
      // Lines taken out: the point they stood at is the start of the next line with something on it, where there is one.
      let at = end;
      while (at < after.length && blankByte(after[at])) at++;
      if (at < after.length) while (at > end && after[at - 1] !== LF && after[at - 1] !== CR) at--;
      else at = after.length;
      places.push({ start: at, end: at, kind: 'removed', added: 0, removed: gone });
      continue;
    }
    if (gone > 0) {
      // What the two lines of a pair share is not the change: a value changed in a file that is all one line is that value.
      let from = a.starts[run.a0]!;
      let to = a.starts[run.a1]!;
      while (start < end && from < to && after[start] === before[from]) start++, from++;
      while (end > start && to > from && after[end - 1] === before[to - 1]) end--, to--;
      // Out to whole characters: three bytes at the most follow a character's first.
      for (let k = 0; k < 3 && start > 0 && continues(after[start]); k++) start--;
      for (let k = 0; k < 3 && end > start && continues(after[end]); k++) end++;
    }
    while (start < end && blankByte(after[start])) start++;
    while (end > start && blankByte(after[end - 1])) end--;
    if (start === end) {
      // Words only taken out: the place is the character they followed, or on a line now begun later the one they led to,
      // so it is in the part that lost them and never on the line's ending.
      const first = b.starts[run.b0]!;
      const last = b.starts[run.b1]!;
      while (start > first && blankByte(after[start - 1])) start--;
      end = start;
      if (start > first) start--;
      else {
        while (start < last && blankByte(after[start])) start++;
        end = Math.min(last, start + 1);
      }
      for (let k = 0; k < 3 && start > 0 && continues(after[start]); k++) start--;
      for (let k = 0; k < 3 && continues(after[end]); k++) end++;
    }
    places.push({ start, end, kind: gone === 0 ? 'added' : 'changed', added: come, removed: gone });
  }

  const differ = before.length !== after.length || alike < after.length;
  const long = Math.max(before.length, after.length);
  // The shared ends are weighed as bytes first, so a file with most of itself left has its lines counted no further.
  const whole = places.length > 0 && (head + tail) * WHOLE_KEPT < long && replaced(a.ids, b.ids, blank);
  return {
    places,
    whole,
    spacing: differ && places.length === 0,
    exact: diff.exact && !numbers.looks.hit,
    grew: before.length > 0 && alike === before.length && after.length > before.length,
  };
}
