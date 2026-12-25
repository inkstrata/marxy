// Where a file's new bytes differ from the ones a reader last saw, as places to go to: runs of lines that were changed,
// added or taken out, each with the bytes it stands at in the new file. No DOM, no Node built-ins.
//
// What the two sides share at their start and their end is walked over as bytes and never split, so a small change in a big
// file costs one comparison of its bytes and a diff of a few lines. Lines are compared without their endings: a file
// whose line endings changed reads the same, and says so (`spacing`) instead of naming every line. Bytes are read one
// character each (`latin1Text`), so a line's length is its length in bytes whatever the file's encoding, broken UTF-8 included.

import { latin1Text } from '../buffer/latin1.ts';
import { diffLinesDetailed, type DiffLinesOptions } from './lines.ts';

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
  const cuts = (bytes: Uint8Array): boolean => bytes.length - n === from || bytes[bytes.length - n - 1] === LF;
  while (n > 0 && !(cuts(a) && cuts(b))) n--;
  return n;
}

interface Lines {
  /** The lines without their endings, one after another between LFs. */
  readonly text: string;
  /** The byte of the file each line starts at, and the end of the last. */
  readonly starts: number[];
  readonly blank: boolean[];
}

function linesOf(bytes: Uint8Array, from: number, to: number): Lines {
  const raw = latin1Text(bytes, from, to);
  const keys: string[] = [];
  const starts: number[] = [];
  const blank: boolean[] = [];
  let at = 0;
  const put = (end: number, next: number): void => {
    const key = raw.slice(at, end);
    keys.push(key);
    starts.push(from + at);
    blank.push(key.trim() === '');
    at = next;
  };
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    if (c === LF) put(i, i + 1);
    else if (c === CR) {
      const next = raw.charCodeAt(i + 1) === LF ? i + 2 : i + 1;
      put(i, next);
      i = next - 1;
    }
  }
  if (at < raw.length) put(raw.length, raw.length);
  starts.push(to);
  return { text: keys.length === 0 ? '' : `${keys.join('\n')}\n`, starts, blank };
}

/** Whether fewer than one line in `WHOLE_KEPT` of either is in the other, wherever it stands; short files are not asked. */
function replaced(a: readonly string[], b: readonly string[]): boolean {
  const had = new Map<string, number>();
  let old = 0;
  for (const line of a) {
    if (line.trim() === '') continue;
    old++;
    had.set(line, (had.get(line) ?? 0) + 1);
  }
  let now = 0;
  let kept = 0;
  for (const line of b) {
    if (line.trim() === '') continue;
    now++;
    const n = had.get(line) ?? 0;
    if (n === 0) continue;
    kept++;
    had.set(line, n - 1);
  }
  return now > 0 && old > 0 && Math.max(old, now) >= WHOLE_FROM && kept * WHOLE_KEPT < Math.max(old, now);
}

/**
 * The places where `after` differs from `before`, or null when they are too large to compare (`diffLinesDetailed`'s limits).
 * Equal bytes give no places.
 */
export function changedPlaces(before: Uint8Array, after: Uint8Array, opts: DiffLinesOptions = {}): ChangedPlaces | null {
  const alike = sharedStart(before, after);
  let head = alike;
  while (head > 0 && after[head - 1] !== LF) head--;
  const tail = sharedEnd(before, after, head);
  const a = linesOf(before, head, before.length - tail);
  const b = linesOf(after, head, after.length - tail);
  const diff = diffLinesDetailed(a.text, b.text, 'lf', { maxLines: MAX_LINES, maxMs: MAX_MS, ...opts });
  if (diff === null) return null;

  const count = (blank: readonly boolean[], from: number, to: number): number => {
    let n = 0;
    for (let i = from; i < to; i++) if (!blank[i]) n++;
    return n;
  };
  /** Runs of changed lines, as line ranges on both sides. */
  const runs: { a0: number; a1: number; b0: number; b1: number }[] = [];
  let lastKept = Number.POSITIVE_INFINITY;
  for (const op of diff.ops) {
    if (op.kind === 'equal') {
      lastKept = count(b.blank, op.bStart, op.bEnd);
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
    const gone = count(a.blank, run.a0, run.a1);
    const come = count(b.blank, run.b0, run.b1);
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
  const whole = places.length > 0 && (head + tail) * WHOLE_KEPT < long && replaced(diff.aLines, diff.bLines);
  return {
    places,
    whole,
    spacing: differ && places.length === 0,
    exact: diff.exact,
    grew: before.length > 0 && alike === before.length && after.length > before.length,
  };
}
