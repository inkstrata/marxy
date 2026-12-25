// Line diff over source text, bytes-first. No DOM, no Node built-ins (scripts/check-boundaries.mjs).
//
// A "line" keeps its terminator: `b\n`, `b\r\n`, `b\r` and a last `b` with none are four different
// lines, so a CRLF -> LF conversion or a missing final newline is a change, and every op carries the
// exact UTF-8 byte range it covers on both sides (the unit the AST's provenance uses).
//
// Algorithm: trim the common prefix and suffix; anchor on the lines that stand once on both sides, the most of them that
// are in the same order on both (patience), and do the same in each gap between them, so one line moved is that line's
// edit and never its neighbours'. Those anchors are left for a Myers shortest edit where that is surely smaller. A gap
// with no such line gets a Myers search of a length its size allows; past that, the common line that occurs least often is
// the anchor (histogram), or, when every one occurs more than 64 times, Myers has the budget at once.
//
// One work budget covers the whole call: a region that would exceed it is reported as a coarse delete-then-insert, so no
// input can make the call run long, and so does the clock (`maxMs`): past it every region left is reported the same coarse
// way. Lines are compared as numbers, and what is noted of a line stands in an array by its number, so that a unit of work
// costs about the same wherever it is spent. Texts over `maxChars` are not split at all (null). The result is always a valid
// edit script; `exact` says whether it is also minimal-ish (false once any region was given up on).

import { utf8Length } from '../util/count.ts';

export interface LineRun {
  readonly kind: 'equal' | 'delete' | 'insert';
  /** Line indices, half-open, in A and in B. A delete has an empty B range and an insert an empty A range. */
  readonly aStart: number;
  readonly aEnd: number;
  readonly bStart: number;
  readonly bEnd: number;
}

export interface DiffOp extends LineRun {
  /** UTF-8 byte offsets of the same ranges, half-open. */
  readonly aByteStart: number;
  readonly aByteEnd: number;
  readonly bByteStart: number;
  readonly bByteEnd: number;
}

export interface LineUpOptions {
  /** Total work units (line comparisons) before a region degrades to a coarse diff. Default 3,000,000. */
  readonly budget?: number;
  /** Milliseconds of wall clock before every region left degrades to a coarse diff. Default 2,000. */
  readonly maxMs?: number;
  /** The clock, in milliseconds; a test's to move time. Default `Date.now`. */
  readonly now?: () => number;
}

export interface DiffLinesOptions extends LineUpOptions {
  /** Give up (return null) when either side has more lines than this. Default 50,000. */
  readonly maxLines?: number;
  /** Give up (return null) before splitting when either text is longer than this in UTF-16 units. Default 20,000,000. */
  readonly maxChars?: number;
}

export const DEFAULT_MAX_LINES = 50_000;
export const DEFAULT_BUDGET = 3_000_000;
export const DEFAULT_MAX_CHARS = 20_000_000;
export const DEFAULT_MAX_MS = 2_000;
/** A common line occurring more often than this in a region is no anchor; Myers takes over. */
const HISTOGRAM_LIMIT = 64;
/** Work a first Myers search may take in a region: so many units, and so many more for each of its lines, never over a quarter of what is left. */
const MYERS_BASE = 4096;
const MYERS_SHARE = 8;
const TWICE = -1;

export type LineSplit = 'any' | 'lf';

export interface LineDiff {
  readonly ops: DiffOp[];
  readonly aLines: string[];
  readonly bLines: string[];
  /** False when the work budget ran out and at least one region was emitted as a coarse replace. */
  readonly exact: boolean;
  /** True when some line has the same text on both sides and a different terminator. */
  readonly eolChanged: boolean;
}

/** Split keeping terminators. 'any' breaks on \r\n, \n and a lone \r; 'lf' only on \n (git's lines). */
export function splitLines(text: string, split: LineSplit): string[] {
  const out: string[] = [];
  let start = 0;
  const n = text.length;
  for (let i = 0; i < n; i++) {
    const c = text.charCodeAt(i);
    if (c === 10) {
      out.push(text.slice(start, i + 1));
      start = i + 1;
    } else if (c === 13 && split === 'any') {
      const end = text.charCodeAt(i + 1) === 10 ? i + 2 : i + 1;
      out.push(text.slice(start, end));
      start = end;
      i = end - 1;
    }
  }
  if (start < n) out.push(text.slice(start));
  return out;
}

function byteOffsets(lines: string[]): number[] {
  const out = new Array<number>(lines.length + 1);
  let at = 0;
  for (let i = 0; i < lines.length; i++) {
    out[i] = at;
    at += utf8Length(lines[i] as string);
  }
  out[lines.length] = at;
  return out;
}

interface Ctx {
  a: Int32Array;
  b: Int32Array;
  work: number;
  budget: number;
  /** Clock reading after which no region is worked on. */
  deadline: number;
  now: () => number;
  exact: boolean;
  /** By a line's number, scratch for one step of one region and all 0 between them. */
  inA: Int32Array;
  inB: Int32Array;
  /** Matched blocks [aStart, bStart, length], in discovery order. */
  matches: Array<[number, number, number]>;
}

/** Diff two texts. Same as `diffLinesDetailed` but only the ops; null when over `maxLines`. */
export function diffLines(a: string, b: string, opts: DiffLinesOptions = {}): DiffOp[] | null {
  return diffLinesDetailed(a, b, 'any', opts)?.ops ?? null;
}

export function diffLinesDetailed(a: string, b: string, split: LineSplit, opts: DiffLinesOptions = {}): LineDiff | null {
  const maxLines = opts.maxLines ?? DEFAULT_MAX_LINES;
  if (a.length > (opts.maxChars ?? DEFAULT_MAX_CHARS) || b.length > (opts.maxChars ?? DEFAULT_MAX_CHARS)) return null;
  const now = opts.now ?? Date.now;
  const deadline = now() + (opts.maxMs ?? DEFAULT_MAX_MS);
  const aLines = splitLines(a, split);
  const bLines = splitLines(b, split);
  if (aLines.length > maxLines || bLines.length > maxLines) return null;

  const intern = new Map<string, number>();
  const ids = (lines: string[]): Int32Array => {
    const out = new Int32Array(lines.length);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] as string;
      let id = intern.get(line);
      if (id === undefined) {
        id = intern.size;
        intern.set(line, id);
      }
      out[i] = id;
    }
    return out;
  };
  const aIds = ids(aLines);
  const bIds = ids(bLines);
  const { runs, exact } = lineUp(aIds, bIds, intern.size, { ...opts, maxMs: deadline - now() });

  const aOff = byteOffsets(aLines);
  const bOff = byteOffsets(bLines);
  const ops = runs.map((run) => ({ ...run, aByteStart: aOff[run.aStart]!, aByteEnd: aOff[run.aEnd]!, bByteStart: bOff[run.bStart]!, bByteEnd: bOff[run.bEnd]! }));
  return { ops, aLines, bLines, exact, eolChanged: eolChangedIn(ops, aLines, bLines) };
}

/**
 * Line up two texts given as a number for each of their lines, the same number for the same line on either side and every
 * one under `numbers`: the runs that make B of A, in order and over all of both. `exact` as in `LineDiff`.
 */
export function lineUp(a: Int32Array, b: Int32Array, numbers: number, opts: LineUpOptions = {}): { readonly runs: LineRun[]; readonly exact: boolean } {
  const now = opts.now ?? Date.now;
  const deadline = now() + (opts.maxMs ?? DEFAULT_MAX_MS);
  const ctx: Ctx = { a, b, work: 0, budget: opts.budget ?? DEFAULT_BUDGET, deadline, now, exact: true, inA: new Int32Array(numbers), inB: new Int32Array(numbers), matches: [] };
  region(ctx, 0, a.length, 0, b.length);
  return { runs: toRuns(ctx.matches, a.length, b.length), exact: ctx.exact };
}

function region(ctx: Ctx, a0: number, a1: number, b0: number, b1: number): void {
  const stack: number[] = [a0, a1, b0, b1];
  const { a, b } = ctx;
  while (stack.length > 0) {
    let rb1 = stack.pop() as number;
    let rb0 = stack.pop() as number;
    let ra1 = stack.pop() as number;
    let ra0 = stack.pop() as number;
    // Trim the common prefix and suffix.
    let p = 0;
    while (ra0 + p < ra1 && rb0 + p < rb1 && a[ra0 + p] === b[rb0 + p]) p++;
    if (p > 0) ctx.matches.push([ra0, rb0, p]);
    ra0 += p;
    rb0 += p;
    let s = 0;
    while (ra1 - s > ra0 && rb1 - s > rb0 && a[ra1 - s - 1] === b[rb1 - s - 1]) s++;
    if (s > 0) ctx.matches.push([ra1 - s, rb1 - s, s]);
    ra1 -= s;
    rb1 -= s;
    if (ra0 >= ra1 || rb0 >= rb1) continue;

    ctx.work += ra1 - ra0 + (rb1 - rb0);
    if (ctx.work > ctx.budget || ctx.now() > ctx.deadline) {
      ctx.exact = false;
      continue;
    }

    const anchors = onceOnBoth(ctx, ra0, ra1, rb0, rb1);
    const tries = Math.min(MYERS_BASE + MYERS_SHARE * (ra1 - ra0 + (rb1 - rb0)), (ctx.budget - ctx.work) / 4);
    if (anchors.length > 0) {
      const gaps: number[] = [];
      /** The anchors, those that follow on from one another as one block. */
      const blocks: Ctx['matches'] = [];
      /** No fewer lines than this are taken out and put in when the anchors hold. */
      let least = 0;
      let i = ra0;
      let j = rb0;
      for (let k = 0; k <= anchors.length; k += 2) {
        const ai = k < anchors.length ? anchors[k]! : ra1;
        const bj = k < anchors.length ? anchors[k + 1]! : rb1;
        least += Math.abs(ai - i - (bj - j));
        if (ai > i && bj > j) gaps.push(i, ai, j, bj);
        if (k > 0 && ai === i && bj === j) blocks[blocks.length - 1]![2]++;
        else blocks.push([ai, bj, 1]);
        i = ai + 1;
        j = bj + 1;
      }
      // The regions' ends were put in as an anchor of their own.
      if (--blocks[blocks.length - 1]![2] === 0) blocks.pop();
      if (least > 0 && myers(ctx, ra0, ra1, rb0, rb1, least - 1, tries)) continue;
      for (const block of blocks) ctx.matches.push(block);
      for (const at of gaps) stack.push(at);
      continue;
    }
    const rare = rarestCommon(ctx, ra0, ra1, rb0, rb1);
    if (rare === null) continue; // nothing in common: the region is a replace
    if (rare.times > HISTOGRAM_LIMIT) {
      if (!myers(ctx, ra0, ra1, rb0, rb1, Infinity, Infinity)) ctx.exact = false;
      continue;
    }
    if (myers(ctx, ra0, ra1, rb0, rb1, Infinity, tries)) continue;
    const bestJ = rare.at;
    // Among the anchor line's occurrences in A, take the one whose match extends furthest.
    let bi = -1;
    let bLen = 0;
    let bAStart = 0;
    let bBStart = 0;
    for (let i = ra0; i < ra1; i++) {
      if (a[i] !== b[bestJ]) continue;
      let u = 0;
      while (i - u > ra0 && bestJ - u > rb0 && a[i - u - 1] === b[bestJ - u - 1]) u++;
      let d = 0;
      while (i + d < ra1 && bestJ + d < rb1 && a[i + d] === b[bestJ + d]) d++;
      if (u + d > bLen) {
        bLen = u + d;
        bi = i;
        bAStart = i - u;
        bBStart = bestJ - u;
      }
    }
    if (bi < 0) continue;
    ctx.matches.push([bAStart, bBStart, bLen]);
    ctx.work += bLen;
    stack.push(ra0, bAStart, rb0, bBStart);
    stack.push(bAStart + bLen, ra1, bBStart + bLen, rb1);
  }
}

/** The line of B whose text occurs least often in A's region, of those that occur there at all: the first such, and how often. */
function rarestCommon({ a, b, inA: times }: Ctx, a0: number, a1: number, b0: number, b1: number): { readonly at: number; readonly times: number } | null {
  for (let i = a0; i < a1; i++) times[a[i]!]!++;
  let at = -1;
  let least = Infinity;
  for (let j = b0; j < b1 && least > 1; j++) {
    const n = times[b[j]!]!;
    if (n > 0 && n < least) {
      least = n;
      at = j;
    }
  }
  for (let i = a0; i < a1; i++) times[a[i]!] = 0;
  return at < 0 ? null : { at, times: least };
}

/**
 * The lines that stand once in each region, the longest run of them in the same order on both sides: the line of A and the
 * line of B of each in turn.
 */
function onceOnBoth({ a, b, inA, inB }: Ctx, a0: number, a1: number, b0: number, b1: number): Int32Array {
  // By a line's number: one more than where it stands, 0 while it is not seen, `TWICE` once it is seen again.
  for (let i = a0; i < a1; i++) inA[a[i]!] = inA[a[i]!] === 0 ? i + 1 : TWICE;
  for (let j = b0; j < b1; j++) if (inA[b[j]!]! > 0) inB[b[j]!] = inB[b[j]!] === 0 ? j + 1 : TWICE;
  /** Each pair's line of A, in order, and its line of B. */
  const is: number[] = [];
  const js: number[] = [];
  for (let i = a0; i < a1; i++) {
    if (inB[a[i]!]! <= 0) continue;
    is.push(i);
    js.push(inB[a[i]!]! - 1);
  }
  for (let i = a0; i < a1; i++) inA[a[i]!] = inB[a[i]!] = 0;
  // Patience: the least last line of B a run of each length can end on, and the pair each pair follows.
  const ends: number[] = [];
  const after = new Int32Array(is.length);
  for (let k = 0; k < js.length; k++) {
    // The next pair is mostly after all before it; else the place is found by halving.
    let low = 0;
    let high = ends.length;
    if (high > 0 && js[ends[high - 1]!]! < js[k]!) low = high;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (js[ends[mid]!]! < js[k]!) low = mid + 1;
      else high = mid;
    }
    after[k] = low > 0 ? ends[low - 1]! : -1;
    ends[low] = k;
  }
  const out = new Int32Array(2 * ends.length);
  for (let k = ends.length > 0 ? ends[ends.length - 1]! : -1, at = out.length - 2; k >= 0; k = after[k]!, at -= 2) {
    out[at] = is[k]!;
    out[at + 1] = js[k]!;
  }
  return out;
}

/**
 * Myers O(ND) on a region whose ends already differ, for an edit of at most `most` lines found within `tries` units of
 * work. False (no matches added) when there is none, or the budget ran out.
 */
function myers(ctx: Ctx, a0: number, a1: number, b0: number, b1: number, most: number, tries: number): boolean {
  const { a, b } = ctx;
  const n = a1 - a0;
  const m = b1 - b0;
  const until = Math.min(ctx.budget, ctx.work + tries);
  // An edit of d lines takes the sum of 1 to d in work at least: no longer one is found by then.
  const max = Math.min(n + m, most, Math.floor(Math.sqrt(2 * (until - ctx.work))));
  const v = new Int32Array(2 * max + 3);
  const off = max + 1;
  /** After each d, how far each diagonal it reached had come: -d, -d + 2 and so on to d. */
  const trace: Int32Array[] = [];
  v[off + 1] = 0;
  let found = -1;
  for (let d = 0; d <= max && found < 0; d++) {
    ctx.work += d + 1;
    if (ctx.work > until || ctx.now() > ctx.deadline) return false;
    for (let k = -d; k <= d; k += 2) {
      let x: number;
      if (k === -d || (k !== d && (v[off + k - 1] as number) < (v[off + k + 1] as number))) x = v[off + k + 1] as number;
      else x = (v[off + k - 1] as number) + 1;
      let y = x - k;
      const sx = x;
      while (x < n && y < m && a[a0 + x] === b[b0 + y]) {
        x++;
        y++;
      }
      ctx.work += x - sx;
      v[off + k] = x;
      if (x >= n && y >= m) found = d;
    }
    const slice = new Int32Array(d + 1);
    for (let i = 0; i <= d; i++) slice[i] = v[off - d + 2 * i]!;
    trace.push(slice);
    if (ctx.work > until) return false;
  }
  if (found < 0) return false;
  let x = n;
  let y = m;
  const found2: Array<[number, number, number]> = [];
  for (let d = found; d > 0; d--) {
    const prev = trace[d - 1] as Int32Array;
    const k = x - y;
    /** Where diagonal k + 1 stands in `prev`; k - 1 is the one before it. */
    const up = (k + d) / 2;
    const down = k === -d || (k !== d && prev[up - 1]! < prev[up]!);
    const prevK = down ? k + 1 : k - 1;
    const prevX = prev[down ? up : up - 1]!;
    const prevY = prevX - prevK;
    const midX = down ? prevX : prevX + 1;
    if (x - midX > 0) found2.push([a0 + midX, b0 + (midX - k), x - midX]);
    x = prevX;
    y = prevY;
  }
  if (x > 0) found2.push([a0, b0, x]);
  for (const mt of found2) ctx.matches.push(mt);
  return true;
}

function toRuns(matches: Array<[number, number, number]>, an: number, bn: number): LineRun[] {
  matches.sort((p, q) => p[0] - q[0]);
  const ops: LineRun[] = [];
  const push = (kind: LineRun['kind'], aStart: number, aEnd: number, bStart: number, bEnd: number): void => {
    ops.push({ kind, aStart, aEnd, bStart, bEnd });
  };
  const gap = (i: number, j: number, ai: number, bj: number): void => {
    if (ai > i) push('delete', i, ai, j, j);
    if (bj > j) push('insert', ai, ai, j, bj);
  };
  let i = 0;
  let j = 0;
  let pendA = -1;
  let pendB = -1;
  let pendLen = 0;
  const flush = (): void => {
    if (pendLen > 0) push('equal', pendA, pendA + pendLen, pendB, pendB + pendLen);
    pendLen = 0;
  };
  for (const [ai, bj, len] of matches) {
    if (pendLen > 0 && ai === pendA + pendLen && bj === pendB + pendLen) {
      pendLen += len;
    } else {
      flush();
      gap(i, j, ai, bj);
      pendA = ai;
      pendB = bj;
      pendLen = len;
    }
    i = ai + len;
    j = bj + len;
  }
  flush();
  gap(i, j, an, bn);
  return ops;
}

const stripEnding = (line: string): string => (line.endsWith('\r\n') ? line.slice(0, -2) : line.endsWith('\n') || line.endsWith('\r') ? line.slice(0, -1) : line);

/** Within each replaced region, is there a line whose text survives but whose terminator changed? */
function eolChangedIn(ops: DiffOp[], aLines: string[], bLines: string[]): boolean {
  for (let k = 0; k + 1 < ops.length; k++) {
    const del = ops[k] as DiffOp;
    const ins = ops[k + 1] as DiffOp;
    if (del.kind !== 'delete' || ins.kind !== 'insert') continue;
    const seen = new Map<string, string>();
    for (let i = del.aStart; i < del.aEnd; i++) {
      const line = aLines[i] as string;
      const text = stripEnding(line);
      if (!seen.has(text)) seen.set(text, line);
    }
    for (let j = ins.bStart; j < ins.bEnd; j++) {
      const line = bLines[j] as string;
      const was = seen.get(stripEnding(line));
      if (was !== undefined && was !== line) return true;
    }
  }
  return false;
}
