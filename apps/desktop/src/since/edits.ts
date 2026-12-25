// The edits between two versions of a file, and where a range of the one is in the other. What is typed in Source reaches
// the store as one splice from its first change to its last, over everything between them that nobody touched: here that
// splice is taken apart into the edits it is made of.
//
// What the two versions share is walked over as bytes. Where they part, a few lines of each are compared, and more only
// until both are in step again: the work goes with the edits, not with the file. Then the words of the lines that differ,
// the same way, so a file that is all one line is no special case.
import { diffLines, latin1Text } from '@marxy/core';
import { reloadSplice } from '../depths/depth-maths.ts';

export interface Range {
  readonly start: number;
  readonly end: number;
}

interface Edit {
  /** The bytes of `before` it took, and how many bytes of `after` stand there. */
  readonly start: number;
  readonly removed: number;
  readonly inserted: number;
  /** The time ran out here: what it spans may hold several edits, and text that nobody touched. */
  readonly unsure: boolean;
}

/** Lines, or words, compared at first where the two part; four times as many each time that is too few. */
const WINDOW = 64;
/** The two are in step again at a run of equal lines with this many that stand once in each: a heading alone can be anywhere. */
const FIRM = 2;

const LF = 10;
const CR = 13;
/** By byte, 1 for one that ends a line, or a word: a word goes with the one space or sign after it, and any byte past ASCII is part of a word. */
type Ends = Uint8Array;
const LINES: Ends = Uint8Array.from({ length: 256 }, (_, b) => Number(b === LF || b === CR));
const WORDS: Ends = Uint8Array.from({ length: 256 }, (_, b) => Number(b < 0x80 && !/[a-z0-9]/i.test(String.fromCharCode(b))));

/** Whether a line (or word) of `bytes` ends before the byte at `i`; the two bytes of a CRLF are one line's end. */
const endsAt = (bytes: Uint8Array, i: number, ends: Ends): boolean => ends[bytes[i - 1]!] === 1 && !(ends === LINES && bytes[i - 1] === CR && bytes[i] === LF);

/** Where the next `most` lines (or words) of `bytes` from `from` start, and where the last ends. */
function startsOf(bytes: Uint8Array, from: number, to: number, most: number, ends: Ends): number[] {
  const out = [from];
  let i = from;
  while (i < to && out.length <= most) {
    while (i < to && ends[bytes[i]!] === 0) i++;
    if (i < to) i++;
    if (i === to || endsAt(bytes, i, ends)) out.push(i);
  }
  return out;
}

/** The edits that make `after` of `before`, in order; at most `maxMs` is spent on them. */
export function editsBetween(before: Uint8Array, after: Uint8Array, maxMs: number): Edit[] {
  const until = Date.now() + maxMs;
  const out: Edit[] = [];
  const put = (x0: number, x1: number, y0: number, y1: number, unsure = false): void => {
    const s = reloadSplice(before.subarray(x0, x1), after.subarray(y0, y1));
    if (s.removed > 0 || s.inserted > 0) out.push({ start: x0 + s.start, removed: s.removed, inserted: s.inserted, unsure });
  };

  const walk = (x0: number, x1: number, y0: number, y1: number, ends: Ends): void => {
    let i = x0;
    let j = y0;
    for (;;) {
      const most = Math.min(x1 - i, y1 - j);
      let same = 0;
      while (same < most && before[i + same] === after[j + same]) same++;
      if (same === x1 - i && same === y1 - j) return;
      while (same > 0 && !endsAt(before, i + same, ends)) same--;
      i += same;
      j += same;
      if (i === x1 || j === y1) return put(i, x1, j, y1);
      for (let size = WINDOW; ; size *= 4) {
        const a = startsOf(before, i, x1, size, ends);
        const b = startsOf(after, j, y1, size, ends);
        const whole = a[a.length - 1] === x1 && b[b.length - 1] === y1;
        // One line on each side, and they differ: a file that is all one line is not read as text for that.
        const kept = whole && a.length === 2 && b.length === 2 ? [] : inStep(before, a, after, b, whole, until - Date.now());
        if (kept === null) return put(i, x1, j, y1, true);
        if (!whole && kept.length === 0) continue;
        let p = 0;
        let q = 0;
        for (const [a0, a1, b0, b1] of whole ? [...kept, [a.length - 1, a.length - 1, b.length - 1, b.length - 1] as const] : kept) {
          const [from, to, start, end] = [a[p]!, a[a0]!, b[q]!, b[b0]!];
          if (ends === LINES && from < to && start < end) walk(from, to, start, end, WORDS);
          else put(from, to, start, end);
          p = a1;
          q = b1;
        }
        if (whole) return;
        i = a[p]!;
        j = b[q]!;
        break;
      }
    }
  };
  walk(0, before.length, 0, after.length, LINES);
  return out;
}

/**
 * The runs of lines the two share, as line numbers on both sides, up to the last one that is sure (every one when the
 * lines are all there are); null when the time ran out.
 */
function inStep(before: Uint8Array, a: readonly number[], after: Uint8Array, b: readonly number[], whole: boolean, ms: number): (readonly [number, number, number, number])[] | null {
  if (ms <= 0) return null;
  const until = Date.now() + ms;
  const known = new Map<string, number>();
  const number = (bytes: Uint8Array, starts: readonly number[]): { ids: number[]; times: number[] } => {
    const text = latin1Text(bytes, starts[0]!, starts[starts.length - 1]!);
    const times: number[] = [];
    const ids: number[] = [];
    for (let k = 1; k < starts.length; k++) {
      const line = text.slice(starts[k - 1]! - starts[0]!, starts[k]! - starts[0]!);
      let id = known.get(line);
      if (id === undefined) known.set(line, (id = known.size));
      ids.push(id);
      times[id] = (times[id] ?? 0) + 1;
    }
    return { ids, times };
  };
  const was = number(before, a);
  const now = number(after, b);
  const ops = diffLines(`${was.ids.join('\n')}\n`, `${now.ids.join('\n')}\n`, { maxLines: Infinity, maxChars: Infinity, budget: Infinity, maxMs: until - Date.now() });
  // Past the time the comparison is a coarse one, and says so nowhere.
  if (ops === null || Date.now() > until) return null;
  const runs = ops.filter((op) => op.kind === 'equal').map((op) => [op.aStart, op.aEnd, op.bStart, op.bEnd] as const);
  if (whole) return runs;
  let sure = runs.length;
  for (let once = 0; sure > 0; sure--, once = 0) {
    const [from, to] = runs[sure - 1]!;
    for (let k = from; k < to && once < FIRM; k++) if (was.times[was.ids[k]!] === 1 && now.times[was.ids[k]!] === 1) once++;
    if (once === FIRM) break;
  }
  return runs.slice(0, sure);
}

/**
 * Where a range of `before` is in `after`: null for one an edit took the start or the whole of, `'unsure'` when the time ran out before it was found.
 * `keep`: a range typed over is what stands there now instead.
 */
export function throughEdits(before: Uint8Array, after: Uint8Array, maxMs: number, keep = false): (r: Range) => Range | null | 'unsure' {
  const all = reloadSplice(before, after);
  let edits: Edit[] | null = null;
  /** How far the text after the first n edits has moved. */
  const moved = [0];
  return (r) => {
    if (r.end <= all.start || r.start >= all.start + all.removed) return through(all, r, keep);
    if (edits === null) {
      edits = editsBetween(before, after, maxMs);
      for (const e of edits) moved.push(moved[moved.length - 1]! + e.inserted - e.removed);
    }
    const first = countWhile(edits, (e) => e.start + e.removed <= r.start);
    let out: Range | null = r;
    for (let k = countWhile(edits, (e) => e.start < r.end) - 1; out && k >= first; k--) {
      if (edits[k]!.unsure) return 'unsure';
      out = through(edits[k]!, out, keep);
    }
    const by = moved[first]!;
    return out && { start: out.start + by, end: out.end + by };
  };
}

function through(s: Omit<Edit, 'unsure'>, r: Range, keep: boolean): Range | null {
  const cut = s.start + s.removed;
  const delta = s.inserted - s.removed;
  if (cut <= r.start) return { start: r.start + delta, end: r.end + delta };
  if (s.start >= r.end) return r;
  if (s.start < r.start || (s.start === r.start && cut >= r.end)) return keep ? { start: s.start, end: Math.max(cut, r.end) + delta } : null;
  if (cut > r.end) return { start: r.start, end: s.start + s.inserted };
  return r.end + delta > r.start ? { start: r.start, end: r.end + delta } : null;
}

/** How many at the start of `list` pass `test`, which none after the first that fails does. */
function countWhile<T>(list: readonly T[], test: (item: T) => boolean): number {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (test(list[mid]!)) low = mid + 1;
    else high = mid;
  }
  return low;
}

/**
 * `base` with the edits that made `now` of `was` in it, so that comparing it with `now` gives only what already set `base`
 * apart from `was`. Where `now` has the start or the whole of such a change typed over, it is `now`'s; an edit further in
 * is part of the change, as it is of a range (`throughEdits`). Null when the time ran out.
 */
export function withEdits(base: Uint8Array, was: Uint8Array, now: Uint8Array, maxMs: number): Uint8Array | null {
  const until = Date.now() + maxMs;
  type Put = Range & { readonly bytes: Uint8Array; readonly own: boolean };
  const puts = (to: Uint8Array, own: boolean): Put[] | null => {
    const out: Put[] = [];
    let moved = 0;
    for (const e of editsBetween(was, to, until - Date.now())) {
      if (e.unsure) return null;
      out.push({ start: e.start, end: e.start + e.removed, bytes: to.subarray(e.start + moved, e.start + moved + e.inserted), own });
      moved += e.inserted - e.removed;
    }
    return out;
  };
  const own = puts(now, true);
  const theirs = own && puts(base, false);
  if (!own || !theirs) return null;
  const kept = theirs.filter((t) => {
    const o = own[countWhile(own, (e) => e.end <= t.start)];
    return !o || o.start > t.start || o.start >= t.end || (o.start === t.start && o.end < t.end);
  });
  const outside = own.filter((o) => {
    const t = kept[countWhile(kept, (e) => e.end <= o.start)];
    return !t || t.start >= o.end;
  });
  const parts: Uint8Array[] = [];
  let at = 0;
  // Where both put something at one point, what was there before comes first.
  for (const p of [...kept, ...outside].sort((x, y) => x.start - y.start || x.end - y.end || Number(x.own) - Number(y.own))) {
    parts.push(was.subarray(at, p.start), p.bytes);
    at = p.end;
  }
  parts.push(was.subarray(at));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let n = 0;
  for (const p of parts) {
    out.set(p, n);
    n += p.length;
  }
  return out;
}
