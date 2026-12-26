// A reading place found again in a file that changed while no page showed it. The place is a byte offset, which is only
// right in the bytes it was read in, and those are not kept: a mark beside it is, a line of numbers that says what stood
// there. In the file's new bytes the place is looked for by its own line and the lines before and after it, then by the
// heading it was under. No text is in a mark: a line is a 32-bit hash, and a very short one is only said to be short.
// Where a file is made of like parts (a day's tasks under each day, a log of runs), the headings say which part is the
// place's own, and a line in it goes before one that reads the same in another. No DOM, no Node built-ins.
//
// Work is bounded: a file that did not change, or changed on one side of the place, is told from the lines at two offsets;
// any other is read near those offsets first, then up to `REACH` on either side of them, and no further.

import type { ReadingPosition } from '../contracts/position.ts';

type Place = Pick<ReadingPosition, 'byteOffset' | 'fraction'>;

/** How far either side of where the place may be is read, a step at a time: the next only when the one before told nothing sure. */
const REACH = [32 * 1024, 1024 * 1024] as const;
/** How much of a line its number is made of: enough to tell two records of a log apart. */
const HASHED = 256;
/** How far a line's start, or the next line, is looked for from the place itself. Past it the line is not told. */
const LINE_REACH = 64 * 1024;
/** The headings a mark keeps: the one the place is under, and the two over that, which tell parts of one name apart. */
const HEADINGS = 3;
/** The longest mark this module makes, and so the longest it reads. */
export const PLACE_MARK_MAX = 100;
/** A line shorter than this has no number in a mark: a few characters can be told from one by trying them all. */
const TOLD_FROM = 8;
/** A line this long is known by itself; a shorter one (a brace, a rule, "- [ ] email") only with a neighbour. */
const TELLS_ALONE = 24;
/** Two neighbours this long between them say that the line in their midst, new as it is, stands where the old one did. */
const TELLS_BETWEEN = 24;

const VERSION = '1';
/** In place of a line's number: the file starts or ends there, and a line too short, or too far off, to be told. */
const EDGE = 0;
const UNTOLD = 1;
/** What each step of `ownAs` adds to how well a line fits: more than any line of a part that is less the place's own has. */
const OWN = 10;

const LF = 10;
const CR = 13;
const SPACE = 32;
const TAB = 9;
const HASH = 35;

interface Line {
  /** The first byte that is not a blank, or the line's end when there is none. */
  readonly ink: number;
  /** How many of its bytes count, up to HASHED: 0 for a blank line. */
  readonly length: number;
  readonly hash: number;
  /** The byte the next line starts at; `Infinity` when `reach` ended first. */
  readonly next: number;
}

/** The line that starts at `from`: the blanks at its two ends do not count, so a new indent or line ending changes nothing. */
function lineFrom(bytes: Uint8Array, from: number, reach: number): Line {
  const end = Math.min(bytes.length, from + reach);
  let i = from;
  while (i < end && (bytes[i] === SPACE || bytes[i] === TAB)) i++;
  const ink = i;
  const stop = Math.min(end, ink + HASHED);
  let sum = 0x811c9dc5;
  let hash = sum;
  let length = 0;
  let c = 0;
  for (; i < stop && (c = bytes[i]!) !== LF && c !== CR; i++) {
    sum = Math.imul(sum ^ c, 0x01000193);
    if (c === SPACE || c === TAB) continue;
    hash = sum;
    length = i + 1 - ink;
  }
  while (i < end && (c = bytes[i]!) !== LF && c !== CR) i++;
  const next = i < end ? (c === CR && bytes[i + 1] === LF ? i + 2 : i + 1) : end === bytes.length ? end : Number.POSITIVE_INFINITY;
  return { ink, length, hash: Math.max(UNTOLD + 1, hash >>> 0), next };
}

/** The number a line has in a mark. */
const told = (line: Line): number => (line.length < TOLD_FROM ? UNTOLD : line.hash);

/**
 * How deep a heading the line is: by the `#`s it opens with, or, for a line that `opens` a paragraph, by a line of only
 * `=` or `-` under it; 0 for any other line.
 */
function levelOf(bytes: Uint8Array, line: Line, opens: boolean): number {
  let n = 0;
  while (n < 7 && bytes[line.ink + n] === HASH) n++;
  const c = bytes[line.ink + n];
  if (n > 0 && n < 7 && (c === SPACE || c === TAB)) return n;
  const rule = bytes[line.next];
  if (!opens || (rule !== 61 && rule !== 45) || marksBlock(bytes, line)) return 0;
  const under = lineFrom(bytes, line.next, HASHED);
  return runOf(bytes, line.next) !== under.length ? 0 : rule === 61 ? 1 : 2;
}

/** Whether the line opens a list item, a quote, a table or a piece of HTML, or is a rule itself: a rule under it is no heading's. */
function marksBlock(bytes: Uint8Array, line: Line): boolean {
  let i = line.ink;
  const c = bytes[i]!;
  if (c === 62 || c === 124 || c === 60 || runOf(bytes, i) === line.length) return true;
  while (i < line.ink + 9 && bytes[i]! >= 48 && bytes[i]! <= 57) i++;
  const mark = bytes[i];
  const item = i > line.ink ? mark === 46 || mark === 41 : mark === 45 || mark === 42 || mark === 43;
  return item && (bytes[i + 1] === SPACE || bytes[i + 1] === TAB);
}

/** How often the byte at `at` stands there in a row, counted up to HASHED. */
function runOf(bytes: Uint8Array, at: number): number {
  let run = 1;
  while (run < HASHED && bytes[at + run] === bytes[at]) run++;
  return run;
}

interface Fence {
  readonly char: number;
  readonly run: number;
  /** Nothing follows it, so it may close a block. */
  readonly bare: boolean;
}

/** The run of backticks or tildes that opens or closes a block of code on the line from `start`; null for any other line, one with a span of code among them. */
function fenceOf(bytes: Uint8Array, start: number, line: Line): Fence | null {
  const char = bytes[line.ink]!;
  if ((char !== 96 && char !== 126) || line.ink - start > 3 || bytes[start] === TAB) return null;
  const run = runOf(bytes, line.ink);
  if (run < 3) return null;
  if (char === 96) for (let i = line.ink + run; i < line.ink + line.length; i++) if (bytes[i] === char) return null;
  return { char, run, bare: line.length === run };
}

/** Where the line holding `at` starts, or null when that is past LINE_REACH. */
function lineStart(bytes: Uint8Array, at: number): number | null {
  const limit = Math.max(0, at - LINE_REACH);
  let i = Math.min(at, bytes.length);
  while (i > limit && !(bytes[i - 1] === LF || (bytes[i - 1] === CR && bytes[i] !== LF))) i--;
  return i === 0 || i > limit ? i : null;
}

/** The first line with something on it from `from` on, with the byte it starts at; null when there is none in reach. */
function inkFrom(bytes: Uint8Array, from: number): Line | null | 'edge' {
  const end = from + LINE_REACH;
  let line: Line;
  for (let at = from; at < end; at = line.next) {
    if (at >= bytes.length) return 'edge';
    line = lineFrom(bytes, at, LINE_REACH);
    if (line.length > 0) return line;
  }
  return null;
}

/** The number of the last line with something on it before the line that starts at `from`. */
function hashBefore(bytes: Uint8Array, from: number): number {
  const limit = Math.max(0, from - LINE_REACH);
  let i = from;
  while (i > limit && (bytes[i - 1] === LF || bytes[i - 1] === CR || bytes[i - 1] === SPACE || bytes[i - 1] === TAB)) i--;
  if (i === 0) return EDGE;
  const start = i > limit ? lineStart(bytes, i - 1) : null;
  return start === null ? UNTOLD : told(lineFrom(bytes, start, LINE_REACH));
}

/** What stands at a place: its line and the lines before and after it, blank ones passed over. */
interface Around {
  /** How far the place is from the first byte of its line; below 0 on a blank line, whose place is told by the next line's. */
  readonly into: number;
  readonly line: number;
  readonly before: number;
  readonly after: number;
}

function aroundOf(bytes: Uint8Array, at: number): Around | null {
  const start = lineStart(bytes, at);
  if (start === null) return null;
  const line = inkFrom(bytes, start);
  if (line === null || line === 'edge') return null;
  const next = line.next === Number.POSITIVE_INFINITY ? null : inkFrom(bytes, line.next);
  return { into: at - line.ink, line: told(line), before: hashBefore(bytes, start), after: next === 'edge' ? EDGE : next ? told(next) : UNTOLD };
}

const same = (a: Around | null, b: Around): boolean => a !== null && a.into === b.into && a.line === b.line && a.before === b.before && a.after === b.after;

/**
 * What stands at byte `at` of `bytes`, to be kept beside it; undefined where nothing can be told of it. `headings`: the
 * bytes of the headings the place is under, the nearest first.
 */
export function placeMark(bytes: Uint8Array, at: number, headings: readonly number[] = []): string | undefined {
  const here = aroundOf(bytes, at);
  if (here === null) return undefined;
  const kept = headings.slice(0, HEADINGS);
  const numbers = [bytes.length, here.into, here.line, here.before, here.after, ...kept.flatMap((h) => [at - h, headingHash(bytes, h)])];
  return [VERSION, ...numbers.map((n) => n.toString(36))].join('.');
}

/** The number of the heading whose line `at` is in the first blanks of or at the start of; 0 off the file's ends. */
const headingHash = (bytes: Uint8Array, at: number): number => (at < 0 || at >= bytes.length ? 0 : lineFrom(bytes, at, HASHED * 2).hash);

interface Mark extends Around {
  readonly size: number;
  /** The headings the place was under, the nearest first: how far below each it was, and the number of its line. */
  readonly headings: readonly { readonly under: number; readonly hash: number }[];
}

function readMark(mark: string): Mark | null {
  if (mark.length > PLACE_MARK_MAX) return null;
  const [version, ...rest] = mark.split('.');
  const numbers = rest.map((s) => parseInt(s, 36));
  if (version !== VERSION || numbers.length < 5 || numbers.length > 5 + 2 * HEADINGS || numbers.length % 2 === 0 || !numbers.every(Number.isSafeInteger)) return null;
  const [size, into, line, before, after, ...over] = numbers as [number, number, number, number, number, ...number[]];
  const headings = [];
  for (let i = 0; i < over.length; i += 2) headings.push({ under: over[i]!, hash: over[i + 1]! });
  return { size, into, line, before, after, headings };
}

/** A line that may be the place, how well it fits and, between two that fit as well, how far it is from where it should be. */
interface Found {
  readonly at: number;
  readonly fit: number;
  readonly off: number;
  /** How surely it is in the part of the file the place was in (`ownAs`), and whether its line says enough to be known elsewhere. */
  readonly own: number;
  readonly telling: boolean;
}
/** The line and a neighbour, in the place's own part: nothing further off is looked at. */
const SURE = 6;

/**
 * Where the place `was`, kept with `mark`, is in `bytes`: at its own line, wherever that went; else at the line that now
 * stands between its two neighbours (the block was edited); else at the start of the heading it was under.
 * Null when none of them is within reach, or `mark` is not one: all there is then is the byte.
 */
export function findPlace(bytes: Uint8Array, was: Place, mark: string): Place | null {
  const kept = readMark(mark);
  if (kept === null) return null;
  // Text changed below the place leaves its byte, and text changed above it moves it by what the file grew.
  const stayed = Math.min(Math.max(0, was.byteOffset), bytes.length);
  const moved = Math.min(Math.max(0, was.byteOffset + bytes.length - kept.size), bytes.length);
  const found = (at: number): Place => ({ byteOffset: Math.min(Math.max(0, at), bytes.length), fraction: was.fraction });
  // The place's own headings must be as far above it as they were: in a file of like parts another part reads the same.
  const isAt = (at: number): boolean => same(aroundOf(bytes, at), kept) && kept.headings.every((h) => headingHash(bytes, at - h.under) === h.hash);
  if (isAt(stayed)) return found(stayed);
  if (isAt(moved)) return found(moved);

  const search = createSearch(bytes, kept, stayed, moved);
  for (const reach of REACH) {
    const [low, high] = stayed < moved ? [stayed, moved] : [moved, stayed];
    if (low + reach >= high - reach) search.read(low - reach, high + reach);
    else {
      search.read(low - reach, low + reach);
      search.read(high - reach, high + reach);
    }
    const near = search.best();
    if (near && near.fit >= SURE + OWN * mostOwn(kept)) break;
  }
  const best = search.best();
  const heading = search.heading();
  // The part is there and the line is not: a line of another part is the place's only when it could be no other.
  const elsewhere = best !== null && heading !== null && best.own < heading.own && !best.telling;
  if (best && !elsewhere) return found(best.at + kept.into);
  return heading === null ? null : { byteOffset: heading.at, fraction: 0 };
}

/** A line as the next to another: its number in a mark, and how long it is. */
interface Beside {
  readonly told: number;
  readonly length: number;
}
const besideOf = (line: Line): Beside => ({ told: told(line), length: line.length });

/** The most `ownAs` can say for a mark: 2 with a third heading, 1 with any, 0 with none. */
const mostOwn = (kept: Mark): number => (kept.headings.length > 2 ? 2 : Math.min(kept.headings.length, 1));

function createSearch(bytes: Uint8Array, kept: Mark, stayed: number, moved: number) {
  let best: Found | null = null;
  const { headings } = kept;
  const nearest = headings[0];
  let headingAt: { at: number; own: number; off: number } | null = null;

  const offBy = (at: number, by = 0): number => Math.min(Math.abs(at - stayed + by), Math.abs(at - moved + by));

  /** How well `line`, between `before` and `after`, fits the mark; 0 when it does not. */
  function fitOf(line: Line, before: Beside, after: Beside, own: number): number {
    const beside = before.told === kept.before && kept.before !== UNTOLD;
    const below = after.told === kept.after && kept.after !== UNTOLD;
    if (told(line) === kept.line) return beside && below ? 8 : beside || below ? SURE : line.length >= TELLS_ALONE ? 5 : 0;
    const telling = own > 0 || before.length + after.length >= TELLS_BETWEEN || line.ink + kept.into === stayed;
    return beside && below && telling ? 4 : 0;
  }

  /** Reads the lines from `from` to `to`, each with its neighbours. */
  function read(from: number, to: number): void {
    const start = from <= 0 ? 0 : (lineStart(bytes, from) ?? from);
    let before: Beside = { told: start === 0 ? EDGE : UNTOLD, length: 0 };
    let line: Line | null = null;
    /** Where the last line that reads as the place's heading stood; how surely the lines read now are in the place's own part. */
    let headed = -1;
    let own = 0;
    /** The headings over the line read now, the outermost first; `taken`: the place's heading was met under it already. */
    const over: { readonly level: number; readonly hash: number; taken: boolean }[] = [];
    /**
     * How surely the place's heading, met under `over`, is its own: 0 under another parent, or not the first there; 1 under
     * its parent; 2 when the heading over that agrees too, or was not read. A file's title may carry a date, so with it
     * changed the nearer two still say which part it is.
     */
    const ownAs = (): number => {
      const [, parent, third] = headings;
      const above = over.at(-1);
      if (parent !== undefined && (above?.hash !== parent.hash || above.taken)) return 0;
      if (third === undefined) return 1;
      const top = over.at(-2);
      return top ? (top.hash === third.hash ? 2 : 1) : start > 0 ? 2 : 1;
    };
    // A `#` in a block of code is no heading; read from the middle, the file does not say whether a fence opens or closes one.
    let fence: Fence | null = null;
    const consider = (it: Line, after: Beside): void => {
      const fits = fitOf(it, before, after, own);
      const fit = fits === 0 ? 0 : fits + own * OWN;
      if (fit === 0 || (best && fit < best.fit)) return;
      const at = it.ink;
      const under = nearest === undefined ? 0 : headed < 0 ? bytes.length : Math.abs(at + kept.into - headed - nearest.under);
      const off = under + offBy(at, kept.into);
      // Two lines that fit as well say that the line is one of many: it is not known by itself.
      const telling = it.length >= TELLS_ALONE && (best === null || fit > best.fit || (best.at === at && best.telling));
      if (!best || fit > best.fit || off < best.off) best = { at, fit, off, own, telling };
      else if (!telling && best.at !== at) best = { ...best, telling: false };
    };
    let at = start;
    /** Whether nothing stands on the line before the one read now. */
    let blank = start === 0;
    while (at < bytes.length && at < to + LINE_REACH) {
      const from = at;
      const next = lineFrom(bytes, from, Math.max(0, to - from) + LINE_REACH);
      at = next.next;
      if (next.length === 0) {
        blank = true;
        continue;
      }
      const opens = blank && next.ink === from;
      blank = false;
      if (line) {
        consider(line, besideOf(next));
        before = besideOf(line);
      }
      // One line past the end, read for the last one's neighbour.
      if (next.ink >= to) return;
      line = next;
      const mark = start === 0 ? fenceOf(bytes, from, next) : null;
      if (mark) {
        if (!fence) fence = mark;
        else if (mark.bare && mark.char === fence.char && mark.run >= fence.run) fence = null;
      }
      if (fence) continue;
      // A heading of another format is known by its line alone: it stands as deep as the place had it.
      const kin = headings.findIndex((h) => h.hash === next.hash);
      const level = levelOf(bytes, next, opens) || (kin < 0 ? 0 : headings.length - kin);
      if (level === 0) continue;
      while (over.length > 0 && over.at(-1)!.level >= level) over.pop();
      own = 0;
      if (kin === 0) {
        headed = next.ink;
        // Two parts can each have a "Fixed": the first one under its own headings is the place's.
        own = ownAs();
        const parent = over.at(-1);
        if (own > 0 && parent) parent.taken = true;
        const off = offBy(headed, headings[0]!.under);
        if (!headingAt || own > headingAt.own || (own === headingAt.own && off < headingAt.off)) headingAt = { at: headed, own, off };
      }
      over.push({ level, hash: next.hash, taken: false });
    }
    if (line) consider(line, { told: at === bytes.length ? EDGE : UNTOLD, length: 0 });
  }

  return {
    read,
    best: (): Found | null => best,
    /** Where the heading the place was under is, and how surely it is that one; null when it was not read. */
    heading: (): { readonly at: number; readonly own: number } | null => headingAt,
  };
}
