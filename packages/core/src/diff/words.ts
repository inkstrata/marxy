// Which words of a changed line changed. In a run of removed lines followed by added lines, each added line is paired
// with the removed line most like it, and the words the two do not share are the ones to mark. A line with no likely
// partner is left whole: a rewrite is not a word change. Pure; no DOM.

import { type Budget, budget } from '../util/budget.ts';

const TOKEN = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu;

/** Words, runs of space, and each other character on its own. It stops after `limit` tokens, so a long line costs the limit. */
export function wordTokens(text: string, limit = Infinity): string[] {
  const out: string[] = [];
  const re = new RegExp(TOKEN.source, TOKEN.flags);
  // Every alternative matches at least one character, so the loop always advances.
  while (out.length < limit) {
    const m = re.exec(text);
    if (m === null) break;
    out.push(m[0]);
  }
  return out;
}

export interface WordPair {
  /** Indices into the removed and the added lines. */
  readonly del: number;
  readonly add: number;
  readonly delTokens: readonly string[];
  readonly addTokens: readonly string[];
  /** Per token: true where it is not in the other line. */
  readonly delChanged: readonly boolean[];
  readonly addChanged: readonly boolean[];
}

/**
 * Past these, a run or a line is left whole. Two short lines are compared in a table of their tokens; of two long ones,
 * what they do not share at their start and end is walked edit by edit for at most `MAX_STEPS`, the cells of the largest
 * table. So a long paragraph with a few words changed anywhere in it is read, and one rewritten is not.
 */
const MAX_RUN = 40;
const MAX_LINE_TOKENS = 4000;
const MAX_TOKENS = 400;
const MAX_STEPS = MAX_TOKENS * MAX_TOKENS;
/** A pair shares at least this share of its words, or it is two different lines. */
const LIKE = 0.4;

/**
 * What the runs of one diff may cost together, in cells of a table: WORD_WORK of them take a few dozen milliseconds. It is
 * counted and not timed, so the same diff is marked the same on every machine.
 */
const WORD_WORK = 20_000_000;
/** What the rest of the work costs in cells: a line, splitting off a token, a step of the walk, a pair looked at, a pair compared, and each token of that. */
const LINE_CELLS = 100;
const TOKEN_CELLS = 25;
const STEP_CELLS = 5;
const LOOK_CELLS = 5;
const PAIR_CELLS = 100;
const PAIR_TOKEN_CELLS = 8;

/**
 * The work for one diff, shared by its runs in the order they are given: once it is spent (`hit`), the lines that are
 * left are not marked by word.
 */
export const wordWork = (): Budget => budget(WORD_WORK);

const isSpace = (t: string): boolean => /^\s/u.test(t);

/** A line's tokens as numbers, the same one for the same text; a run of space is below zero. */
type Ids = Int32Array;

interface Line {
  readonly tokens: readonly string[];
  readonly ids: Ids;
  readonly words: number;
}

/** The lines of a run, their tokens numbered together. */
function readLines(lines: readonly string[], ids: Map<string, number>): Line[] {
  return lines.map((line) => {
    // One token past the cap is enough to know a line is too long to read word by word.
    const tokens = wordTokens(line, MAX_LINE_TOKENS + 1);
    let words = 0;
    const own = Int32Array.from(tokens, (t) => {
      let id = ids.get(t);
      if (id === undefined) ids.set(t, (id = isSpace(t) ? -1 - ids.size : 1 + ids.size));
      if (id > 0) words++;
      return id;
    });
    return { tokens, ids: own, words };
  });
}

interface Common {
  readonly keepA: boolean[];
  readonly keepB: boolean[];
  readonly sameWords: number;
}

/**
 * `common` of two lines, what they share at their start and end set aside first, so a line pays for the stretch that
 * changed and not for its length. Null when that is too much, or `work` is spent.
 */
export function commonOfLines(a: Ids, b: Ids, work: Budget): Common | null {
  if (!work.take(PAIR_CELLS + PAIR_TOKEN_CELLS * (a.length + b.length))) return null;
  const most = Math.min(a.length, b.length);
  let head = 0;
  while (head < most && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < most - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const table = Math.max(a.length, b.length) - head - tail <= MAX_TOKENS;
  if (table && !work.take((a.length - head - tail) * (b.length - head - tail))) return null;
  if (a.length <= MAX_TOKENS && b.length <= MAX_TOKENS) return common(a, b, head, tail);
  const midA = a.subarray(head, a.length - tail);
  const midB = b.subarray(head, b.length - tail);
  const inner = table ? common(midA, midB) : commonByEdits(midA, midB, work);
  if (inner === null) return null;
  // All of what stands before and after is in both.
  const keepA = new Array<boolean>(a.length).fill(true);
  const keepB = new Array<boolean>(b.length).fill(true);
  for (let i = 0; i < midA.length; i++) keepA[head + i] = inner.keepA[i]!;
  for (let j = 0; j < midB.length; j++) keepB[head + j] = inner.keepB[j]!;
  let { sameWords } = inner;
  for (let i = 0; i < head; i++) if (a[i]! > 0) sameWords++;
  for (let i = a.length - tail; i < a.length; i++) if (a[i]! > 0) sameWords++;
  return { keepA, keepB, sameWords };
}

/**
 * `common` for lines too long for a table: the fewest tokens taken out and put in, found one more at a time (Myers), so
 * the cost follows what changed and not how far apart it is. It keeps as many tokens as the table does, not always the
 * same ones. Null after `MAX_STEPS` tokens and diagonals looked at, or when `work` has less than that left.
 */
export function commonByEdits(a: Ids, b: Ids, work: Budget): Common | null {
  const n = a.length;
  const m = b.length;
  if (!work.take(MAX_STEPS * STEP_CELLS)) return null;
  let left = MAX_STEPS;
  /** For each count of edits, how far into `a` each diagonal (-d, -d + 2, ... d) got. */
  const reached: Int32Array[] = [];
  for (let d = 0; ; d++) {
    const row = new Int32Array(d + 1);
    const before = reached[d - 1];
    reached.push(row);
    for (let i = 0; i <= d; i++) {
      if (--left < 0) return null;
      const k = 2 * i - d;
      let x = before === undefined ? 0 : startOf(before, d, i);
      while (x < n && x - k < m && a[x] === b[x - k]) {
        if (--left < 0) return null;
        x++;
      }
      row[i] = x;
      if (x >= n && x - k >= m) {
        work.give(left * STEP_CELLS);
        return walkBack(d, i);
      }
    }
  }

  /** Where the `i`th diagonal of `d` edits starts, from the row before: past a token of `b` put in, or one of `a` taken out. */
  function startOf(before: Int32Array, d: number, i: number): number {
    const putIn = i < d ? before[i]! : -1;
    const takenOut = i > 0 ? before[i - 1]! + 1 : -1;
    return putIn >= takenOut ? putIn : takenOut;
  }

  function walkBack(edits: number, diagonal: number): Common {
    const keepA = new Array<boolean>(n).fill(false);
    const keepB = new Array<boolean>(m).fill(false);
    let sameWords = 0;
    for (let d = edits, i = diagonal; d >= 0; d--) {
      const before = reached[d - 1];
      const start = before === undefined ? 0 : startOf(before, d, i);
      const k = 2 * i - d;
      for (let x = reached[d]![i]! - 1; x >= start; x--) {
        keepA[x] = keepB[x - k] = true;
        if (a[x]! > 0) sameWords++;
      }
      // A token put in came from the diagonal above, which has this one's place in the row before; one taken out from the one below.
      if (before !== undefined && !(i < d && before[i] === start)) i--;
    }
    return { keepA, keepB, sameWords };
  }
}

/**
 * What two short lines share: the longest run of tokens in both, in order, from a table of every pair. The table leaves
 * out the `head` and `tail` tokens the two are known to share at their start and end, and the answer is the same.
 */
export function common(a: Ids, b: Ids, head = 0, tail = 0): Common {
  const endA = a.length - tail;
  const endB = b.length - tail;
  const n = endA - head;
  const m = endB - head;
  const w = m + 1;
  const table = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    const token = a[head + i];
    const row = i * w;
    let after = 0;
    let below = 0;
    for (let j = m - 1; j >= 0; j--) {
      const diagonal = below;
      below = table[row + w + j]!;
      after = token === b[head + j] ? diagonal + 1 : below > after ? below : after;
      table[row + j] = after;
    }
  }
  const keepA = new Array<boolean>(a.length).fill(false);
  const keepB = new Array<boolean>(b.length).fill(false);
  let sameWords = 0;
  // Which of the two gives up a token where they differ. Past the table one of them has only the shared end left, and
  // the other is read on to where that end begins again.
  const skipsA = (i: number, j: number): boolean =>
    i < endA && j < endB ? table[(i - head + 1) * w + j - head]! >= table[(i - head) * w + j - head + 1]! : i - endA < j - endB;
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      keepA[i] = keepB[j] = true;
      if (a[i]! > 0) sameWords++;
      i++;
      j++;
    } else if (skipsA(i, j)) i++;
    else j++;
  }
  return { keepA, keepB, sameWords };
}

/**
 * The pairs to mark between a run of removed lines and the run of added lines after it (marker characters left off).
 * `work` is the diff's, given to each of its runs in turn.
 */
export function pairChangedLines(dels: readonly string[], adds: readonly string[], work: Budget = wordWork()): WordPair[] {
  if (work.hit || dels.length === 0 || adds.length === 0 || dels.length > MAX_RUN || adds.length > MAX_RUN) return [];
  const ids = new Map<string, number>();
  const del = readLines(dels, ids);
  const add = readLines(adds, ids);
  const tokens = [...del, ...add].reduce((n, line) => n + line.tokens.length, 0);
  if (!work.take(tokens * TOKEN_CELLS + (del.length + add.length) * LINE_CELLS)) return [];
  const used = new Set<number>();
  const pairs: WordPair[] = [];
  for (const [j, to] of add.entries()) {
    if (to.tokens.length > MAX_LINE_TOKENS || to.words === 0) continue;
    if (!work.take(del.length * LOOK_CELLS)) return pairs;
    let best = -1;
    let bestScore = 0;
    let bestKeep: Common | null = null;
    for (const [i, from] of del.entries()) {
      if (used.has(i) || from.tokens.length > MAX_LINE_TOKENS) continue;
      const longer = Math.max(from.words, to.words, 1);
      // Every word of the shorter one shared would still not do.
      const most = Math.min(from.words, to.words) / longer;
      if (most < LIKE || most <= bestScore) continue;
      const r = commonOfLines(from.ids, to.ids, work);
      // A line compared with only some of the others could be paired with the wrong one.
      if (work.hit) return pairs;
      if (r === null) continue;
      const score = r.sameWords / longer;
      if (score > bestScore) [best, bestScore, bestKeep] = [i, score, r];
    }
    if (best < 0 || !bestKeep || bestScore < LIKE) continue;
    const from = del[best]!;
    const { keepA, keepB } = bestKeep;
    const delChanged = keepA.map((kept, k) => !kept && from.ids[k]! > 0);
    const addChanged = keepB.map((kept, k) => !kept && to.ids[k]! > 0);
    // Lines that differ only in space are left whole too: nothing word-sized changed.
    if (!delChanged.includes(true) && !addChanged.includes(true)) continue;
    used.add(best);
    pairs.push({ del: best, add: j, delTokens: from.tokens, addTokens: to.tokens, delChanged, addChanged });
  }
  return pairs;
}
