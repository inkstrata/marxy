// Which words of a changed line changed. In a run of removed lines followed by added lines, each added line is paired
// with the removed line most like it, and the words the two do not share are the ones to mark. A line with no likely
// partner is left whole: a rewrite is not a word change. Pure; no DOM.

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
 * table, and for `MAX_RUN_STEPS` in a whole run. So a long paragraph with a few words changed anywhere in it is read, and
 * one rewritten is not.
 */
const MAX_RUN = 40;
const MAX_LINE_TOKENS = 4000;
const MAX_TOKENS = 400;
const MAX_STEPS = MAX_TOKENS * MAX_TOKENS;
const MAX_RUN_STEPS = MAX_RUN * MAX_STEPS;
/** A pair shares at least this share of its words, or it is two different lines. */
const LIKE = 0.4;

const isSpace = (t: string): boolean => /^\s+$/u.test(t);

interface Common {
  readonly keepA: boolean[];
  readonly keepB: boolean[];
  readonly sameWords: number;
}

/** The steps a run of lines has left for its long ones. */
interface Budget {
  steps: number;
}

/** `common` of two lines, the words shared at their start and end set aside first when either is long; null when what is left is too much. */
function commonOfLines(a: readonly string[], b: readonly string[], budget: Budget): Common | null {
  if (a.length <= MAX_TOKENS && b.length <= MAX_TOKENS) return common(a, b);
  const most = Math.min(a.length, b.length);
  let head = 0;
  while (head < most && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < most - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const midA = a.slice(head, a.length - tail);
  const midB = b.slice(head, b.length - tail);
  const inner = midA.length > MAX_TOKENS || midB.length > MAX_TOKENS ? commonByEdits(midA, midB, budget) : common(midA, midB);
  if (inner === null) return null;
  const ends = (kept: readonly boolean[]): boolean[] => [...new Array<boolean>(head).fill(true), ...kept, ...new Array<boolean>(tail).fill(true)];
  let sameWords = inner.sameWords;
  for (let i = 0; i < a.length; i++) if ((i < head || i >= a.length - tail) && !isSpace(a[i]!)) sameWords++;
  return { keepA: ends(inner.keepA), keepB: ends(inner.keepB), sameWords };
}

/**
 * `common` for lines too long for a table: the fewest tokens taken out and put in, found one more at a time (Myers), so
 * the cost follows what changed and not how far apart it is. It keeps as many tokens as the table does, not always the
 * same ones. Null after `MAX_STEPS` tokens and diagonals looked at, or when the run has no steps left.
 */
export function commonByEdits(a: readonly string[], b: readonly string[], budget: Budget): Common | null {
  const n = a.length;
  const m = b.length;
  let left = Math.min(MAX_STEPS, budget.steps);
  budget.steps -= left;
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
        budget.steps += left;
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
        if (!isSpace(a[x]!)) sameWords++;
      }
      // A token put in came from the diagonal above, which has this one's place in the row before; one taken out from the one below.
      if (before !== undefined && !(i < d && before[i] === start)) i--;
    }
    return { keepA, keepB, sameWords };
  }
}

/** What two short lines share: the longest run of tokens in both, in order, from a table of every pair. */
export function common(a: readonly string[], b: readonly string[]): Common {
  const n = a.length;
  const m = b.length;
  const w = m + 1;
  const table = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * w + j] = a[i] === b[j] ? table[(i + 1) * w + j + 1]! + 1 : Math.max(table[(i + 1) * w + j]!, table[i * w + j + 1]!);
    }
  }
  const keepA = new Array<boolean>(n).fill(false);
  const keepB = new Array<boolean>(m).fill(false);
  let sameWords = 0;
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (a[i] === b[j]) {
      keepA[i] = keepB[j] = true;
      if (!isSpace(a[i]!)) sameWords++;
      i++;
      j++;
    } else if (table[(i + 1) * w + j]! >= table[i * w + j + 1]!) i++;
    else j++;
  }
  return { keepA, keepB, sameWords };
}

/** The pairs to mark between a run of removed lines and the run of added lines after it (marker characters left off). */
export function pairChangedLines(dels: readonly string[], adds: readonly string[]): WordPair[] {
  if (dels.length === 0 || adds.length === 0 || dels.length > MAX_RUN || adds.length > MAX_RUN) return [];
  // One token past the cap is enough to know a line is too long to read word by word.
  const delTokens = dels.map((line) => wordTokens(line, MAX_LINE_TOKENS + 1));
  const addTokens = adds.map((line) => wordTokens(line, MAX_LINE_TOKENS + 1));
  const words = (ts: readonly string[]): number => ts.filter((t) => !isSpace(t)).length;
  const budget: Budget = { steps: MAX_RUN_STEPS };
  const used = new Set<number>();
  const pairs: WordPair[] = [];
  for (let add = 0; add < addTokens.length; add++) {
    const at = addTokens[add]!;
    if (at.length > MAX_LINE_TOKENS) continue;
    let best = -1;
    let bestScore = 0;
    let bestKeep: Common | null = null;
    for (let del = 0; del < delTokens.length; del++) {
      const dt = delTokens[del]!;
      if (used.has(del) || dt.length > MAX_LINE_TOKENS) continue;
      const r = commonOfLines(dt, at, budget);
      if (r === null) continue;
      const score = r.sameWords / Math.max(words(dt), words(at), 1);
      if (score > bestScore) [best, bestScore, bestKeep] = [del, score, r];
    }
    if (best < 0 || !bestKeep || bestScore < LIKE) continue;
    const keep = bestKeep;
    const delChanged = delTokens[best]!.map((t, k) => !keep.keepA[k] && !isSpace(t));
    const addChanged = at.map((t, k) => !keep.keepB[k] && !isSpace(t));
    // Lines that differ only in space are left whole too: nothing word-sized changed.
    if (!delChanged.includes(true) && !addChanged.includes(true)) continue;
    used.add(best);
    pairs.push({ del: best, add, delTokens: delTokens[best]!, addTokens: at, delChanged, addChanged });
  }
  return pairs;
}
