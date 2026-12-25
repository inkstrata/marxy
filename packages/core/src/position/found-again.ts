// A reading place found again in a file that changed while no page showed it. The place is a byte offset, which is only
// right in the bytes it was read in, and those are not kept: a mark beside it is, a line of numbers that says what stood
// there. In the file's new bytes the place is looked for by its own line and the lines before and after it, then by the
// heading it was under. No text is in a mark: each line is a 32-bit hash. No DOM, no Node built-ins.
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
/** The headings a mark keeps: the one the place is under, and the one over that, which tells two of one name apart. */
const HEADINGS = 2;
/** The longest mark this module makes, and so the longest it reads. */
export const PLACE_MARK_MAX = 100;
/** A line this long is known by itself; a shorter one (a brace, a rule, "- [ ] email") only with a neighbour. */
const TELLS_ALONE = 24;
/** Two neighbours this long between them say that the line in their midst, new as it is, stands where the old one did. */
const TELLS_BETWEEN = 24;

const VERSION = '1';
/** In place of a line's number: the file starts or ends there, and a line too far off to be told. */
const EDGE = 0;
const UNTOLD = 1;

const LF = 10;
const CR = 13;
const SPACE = 32;
const TAB = 9;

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
  return start === null ? UNTOLD : lineFrom(bytes, start, LINE_REACH).hash;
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
  return { into: at - line.ink, line: line.hash, before: hashBefore(bytes, start), after: next === 'edge' ? EDGE : (next?.hash ?? UNTOLD) };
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
  const under = kept.length === 0 ? 0 : at - kept[0]!;
  const numbers = [bytes.length, here.into, here.line, here.before, here.after, under, ...kept.map((h) => lineFrom(bytes, h, HASHED * 2).hash)];
  return [VERSION, ...numbers.map((n) => n.toString(36))].join('.');
}

interface Mark extends Around {
  readonly size: number;
  /** How far below the nearest heading the place is. */
  readonly under: number;
  readonly headings: readonly number[];
}

function readMark(mark: string): Mark | null {
  if (mark.length > PLACE_MARK_MAX) return null;
  const [version, ...rest] = mark.split('.');
  const numbers = rest.map((s) => parseInt(s, 36));
  if (version !== VERSION || numbers.length < 6 || numbers.length > 6 + HEADINGS || !numbers.every(Number.isSafeInteger)) return null;
  const [size, into, line, before, after, under, ...headings] = numbers as [number, number, number, number, number, number, ...number[]];
  return { size, into, line, before, after, under, headings };
}

/** A line that may be the place, how well it fits and, between two that fit as well, how far it is from where it should be. */
interface Found {
  readonly at: number;
  readonly fit: number;
  readonly off: number;
}
/** The line and a neighbour: nothing further off is looked at. */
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
  const isThere = same(aroundOf(bytes, stayed), kept);
  if (moved === stayed ? isThere : isThere !== same(aroundOf(bytes, moved), kept)) return found(isThere ? stayed : moved);
  // At both, a page made of like parts (a day's list under each day): the heading tells which.
  if (isThere && kept.headings.length === 0) return found(stayed);

  const search = createSearch(bytes, kept, stayed, moved);
  for (const reach of REACH) {
    const [low, high] = stayed < moved ? [stayed, moved] : [moved, stayed];
    if (low + reach >= high - reach) search.read(low - reach, high + reach);
    else {
      search.read(low - reach, low + reach);
      search.read(high - reach, high + reach);
    }
    if ((search.best()?.fit ?? 0) >= SURE) break;
  }
  const best = search.best();
  if (best) return found(best.at + kept.into);
  const heading = search.heading();
  return heading === null ? null : { byteOffset: heading, fraction: 0 };
}

function createSearch(bytes: Uint8Array, kept: Mark, stayed: number, moved: number) {
  let best: Found | null = null;
  const { headings } = kept;
  let headingAt: { at: number; first: boolean; off: number } | null = null;

  const offBy = (at: number, by = 0): number => Math.min(Math.abs(at - stayed + by), Math.abs(at - moved + by));

  /** How well `line`, between `before` and `after`, fits the mark; 0 when it does not. */
  function fitOf(line: Line, before: { hash: number; length: number }, after: { hash: number; length: number }): number {
    const beside = before.hash === kept.before && kept.before !== UNTOLD;
    const below = after.hash === kept.after && kept.after !== UNTOLD;
    if (line.hash === kept.line) return beside && below ? 8 : beside || below ? SURE : line.length >= TELLS_ALONE ? 5 : 0;
    const telling = before.length + after.length >= TELLS_BETWEEN || line.ink + kept.into === stayed;
    return beside && below && telling ? 4 : 0;
  }

  /** Reads the lines from `from` to `to`, each with its neighbours. */
  function read(from: number, to: number): void {
    const start = from <= 0 ? 0 : (lineStart(bytes, from) ?? from);
    let before = { hash: start === 0 ? EDGE : UNTOLD, length: 0 };
    let line: Line | null = null;
    /** Where the last line that reads as the place's heading stood, and whether its parent has come since with none under it. */
    let headed = -1;
    let open = headings.length < 2;
    const consider = (it: Line, after: { hash: number; length: number }): void => {
      const fit = fitOf(it, before, after);
      if (fit === 0 || (best && fit < best.fit)) return;
      const at = it.ink;
      const under = headings.length === 0 ? 0 : headed < 0 ? bytes.length : Math.abs(at + kept.into - headed - kept.under);
      const off = under + offBy(at, kept.into);
      if (!best || fit > best.fit || off < best.off) best = { at, fit, off };
    };
    let at = start;
    while (at < bytes.length && at < to + LINE_REACH) {
      const next = lineFrom(bytes, at, Math.max(0, to - at) + LINE_REACH);
      at = next.next;
      if (next.length === 0) continue;
      if (line) {
        consider(line, next);
        before = line;
      }
      // One line past the end, read for the last one's neighbour.
      if (next.ink >= to) return;
      line = next;
      if (next.hash === headings[1]) open = true;
      if (next.hash !== headings[0]) continue;
      headed = next.ink;
      // Two parts can each have a "Fixed": the first one under its own parent is the place's.
      const off = offBy(headed, kept.under);
      if (!headingAt || (open && !headingAt.first) || (open === headingAt.first && off < headingAt.off)) headingAt = { at: headed, first: open, off };
      if (headings.length > 1) open = false;
    }
    if (line) consider(line, { hash: at === bytes.length ? EDGE : UNTOLD, length: 0 });
  }

  return {
    read,
    best: (): Found | null => best,
    /** Where the heading the place was under is, or null when it was not read. */
    heading: (): number | null => headingAt?.at ?? null,
  };
}
