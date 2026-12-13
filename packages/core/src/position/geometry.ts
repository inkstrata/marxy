// The pure half of the page's geometry table. The table itself is the byte model (`byte-model.ts`): one record per
// top-level block of the parse, with its height in grid units. The mounted-set adapter in the app
// (`apps/desktop/src/view/mounted-set.ts`) feeds it measurements of the blocks that are in the page; what is here
// settles the model against the page after blocks changed size or margins moved, and searches by a place, given a way
// to read one block's real top. No DOM, so every rule can be tested with numbers.
import type { ByteModel } from './byte-model.ts';

/** One top-level block's box: its top relative to the article and its border-box height, in CSS pixels. */
export interface GeometryBox {
  readonly top: number;
  readonly height: number;
}

/**
 * The first record whose bottom is below `y`, as `blockIndexAtReadingLine` searches the block list; the last record
 * when none is. Bottoms never decrease along the records (blocks do not overlap), so this is a binary search.
 */
export function recordIndexAtY(records: readonly GeometryBox[], y: number): number {
  if (records.length === 0) return 0;
  let lo = 0;
  let hi = records.length - 1;
  let ans = records.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = records[mid]!;
    if (r.top + r.height > y - 1e-9) {
      ans = mid;
      hi = mid - 1;
    } else lo = mid + 1;
  }
  return ans;
}

/**
 * The last record whose start is at or before `byte`, or 0. `startAt(i)` is the start of record i; a record with no
 * byte range of its own answers its nearest ranged neighbour's start before it (or -Infinity), so starts never decrease.
 */
export function recordIndexAtByte(count: number, startAt: (i: number) => number, byte: number): number {
  let lo = 0;
  let hi = count - 1;
  let at = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (startAt(mid) <= byte) {
      at = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return at;
}

/**
 * The range of records `[lo, hi]` around `at` that holds at least one record with inner blocks on each side of it,
 * at most `reach` records each way: a position is searched in their inner blocks, which must include the inner
 * block before and after the one under the line, as a search of every block would see them.
 */
export function recordWindow(count: number, at: number, hasInner: (i: number) => boolean, reach = 64): readonly [number, number] {
  if (count === 0) return [0, -1];
  const i = Math.min(Math.max(0, at), count - 1);
  let lo = i - 1;
  while (lo > 0 && i - lo < reach && !hasInner(lo)) lo -= 1;
  let hi = i + 1;
  while (hi < count - 1 && hi - i < reach && !hasInner(hi)) hi += 1;
  return [Math.max(0, lo), Math.min(count - 1, hi)];
}

/**
 * The first index in `[0, count)` for which `past(i)` holds, or `count` when none does; `past` must be false and then
 * true along the indices (a block's bottom is below a line from some block on). Searched outward from `guess` in
 * doubling steps and then by halving, so a good guess costs two or three calls and a bad one about twice the log of
 * how far off it was, never one call per index.
 */
export function firstPastFrom(guess: number, count: number, past: (i: number) => boolean): number {
  if (count <= 0) return 0;
  const at = Math.min(Math.max(0, guess), count - 1);
  // `lo` is known not past (or -1), `hi` known past (or `count`).
  let lo: number;
  let hi: number;
  if (past(at)) {
    hi = at;
    let step = 1;
    lo = at - 1;
    while (lo >= 0 && past(lo)) {
      hi = lo;
      step *= 2;
      lo = hi - step;
    }
    lo = Math.max(-1, lo);
  } else {
    lo = at;
    let step = 1;
    hi = at + 1;
    while (hi < count && !past(hi)) {
      lo = hi;
      step *= 2;
      hi = lo + step;
    }
    hi = Math.min(count, hi);
  }
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (past(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** What settling read and changed. */
export interface SettleResult {
  /** Tops read from the page. */
  readonly reads: number;
  /** Records whose height in units changed. */
  readonly changed: number;
  /** Whether it gave up halving and measured every record up to `last` in one pass. */
  readonly whole: boolean;
}

/** Halvings tried before settling measures every record up to the last one in one pass. */
const MAX_FIXES = 32;

/**
 * Brings the model's heights up to date with the page, for the records `0..last` that are in it.
 *
 * `topAt(i)` is the real top of record `i` in whole grid units, from the first record's top: for a record with
 * nothing drawn it is the next drawn record's, and `topAt(last + 1)` is where the last record ends. Each record's height
 * is set to `topAt(i + 1) - topAt(i)`: a difference of whole-unit tops, so the heights above any record add up to its
 * top in units exactly and no rounding piles up down a long page. A height set moves every record after it with no work
 * of its own (the model's prefix sums).
 *
 * `dirty` are the records reported changed (a size report, a block that came in): measured first, top to bottom. A
 * margin that changed with no block changing size moves part of the page with no report, so the top of each reported
 * record, read to measure it, and the end of the page are checked against the model first; where one disagrees, the
 * first record the model puts somewhere else is found by halving and the height before it set, which moves every
 * record below it at once. Two such changes that cancel out leave the end agreeing, and the next report below them
 * finds them. Each top is read once per call; about one read for the end, and twice the log of the page's length for
 * each margin change; past `MAX_FIXES` of those (a theme change, a new grid unit) one pass over every record.
 */
export function settleUnits(model: ByteModel, dirty: Iterable<number>, topAt: (i: number) => number, last: number): SettleResult {
  let reads = 0;
  let changed = 0;
  const end = Math.min(last, model.count - 1);
  if (end < 0) return { reads, changed, whole: false };
  // Nothing is written to the page while settling: a top read once holds for the whole call.
  const seen = new Map<number, number>();
  const read = (i: number): number => {
    let top = seen.get(i);
    if (top === undefined) {
      reads += 1;
      top = topAt(i);
      seen.set(i, top);
    }
    return top;
  };
  const set = (i: number, units: number): void => {
    const r = model.record(i);
    const next = Math.max(0, Math.round(units));
    if (!r.measured || r.units !== next) changed += 1;
    model.measure(i, next);
  };
  let fixes = 0;
  /** Makes the model's top of `p` the page's, by halving above it; false when it gave up for a whole pass. */
  const agreeAt = (p: number): boolean => {
    for (;;) {
      if (model.topUnits(p) === read(p)) return true;
      if (fixes++ >= MAX_FIXES) return false;
      // Record 0 is where the tops are counted from: it agrees. Find a boundary `b` that disagrees with the one before agreeing.
      let lo = 0;
      let hi = p;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (model.topUnits(mid) === read(mid)) lo = mid;
        else hi = mid;
      }
      set(hi - 1, read(hi) - read(hi - 1));
    }
  };
  let agrees = true;
  const order = [...dirty].filter((i) => i >= 0 && i <= end).sort((a, b) => a - b);
  for (const i of order) {
    if (!(agrees = agreeAt(i))) break;
    set(i, read(i + 1) - read(i));
  }
  if (agrees && agreeAt(end + 1)) return { reads, changed, whole: false };
  // scale: once per page change no halving could follow (a new grid unit, a theme); bounded by the records in the page
  for (let i = 0; i <= end; i++) set(i, read(i + 1) - read(i));
  return { reads, changed, whole: true };
}
