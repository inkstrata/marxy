// Where a margin note sits: on a part, by the lines it spans and the text of its first line. An edit
// or an outside change moves it by the lines added or removed above it (`followLines`); with no earlier text to compare, it is
// found again by that line's text, nearest first, as the prototype's `reanchor` does; a line that is gone leaves the note
// where it was, clamped to the file.

export interface Note {
  /** First line of the part, 0-based. */
  readonly l0: number;
  /** One past its last line. */
  readonly l1: number;
  /** The first line's text, its ending left off: what the note is found again by. */
  readonly key: string;
  readonly text: string;
  /**
   * A note on a part of a kind read from bytes (a cell, a page, a glyph): the part's address, which it is found by; its
   * lines are then 0 and its key empty, and an edit of text never moves it.
   */
  readonly address?: string;
}

/**
 * Whether two notes stand on the same place: one address, or one first line and one key. Notes whose lines were deleted
 * wait on the line above with their own keys, so two on one line are two notes, never one.
 */
export const sameSpot = (a: Note, b: Note): boolean => (a.address !== undefined || b.address !== undefined ? a.address === b.address : a.l0 === b.l0 && a.key === b.key);

/** The lines of `text`, each without its ending (CRLF, LF or CR). */
export function linesOf(text: string): string[] {
  const lines = text.split(/\r\n|\n|\r/);
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  return lines;
}

/** Each note at its line again: unmoved when its line still reads the same, else at the nearest line that does. */
export function reanchor(notes: readonly Note[], lines: readonly string[]): Note[] {
  return notes.map((n) => {
    if (n.address !== undefined || lines[n.l0] === n.key) return n;
    for (let d = 1; d < lines.length; d++) {
      for (const at of [n.l0 + d, n.l0 - d]) {
        if (at >= 0 && at < lines.length && lines[at] === n.key) return { ...n, l0: at, l1: at + (n.l1 - n.l0) };
      }
    }
    const l0 = Math.max(0, Math.min(n.l0, lines.length - 1));
    const l1 = Math.max(l0 + 1, Math.min(n.l1 - n.l0 + l0, lines.length));
    // Unmoved is the same note: the store writes notes.json only for a note that moved.
    return l0 === n.l0 && l1 === n.l1 ? n : { ...n, l0, l1 };
  });
}

/**
 * The notes after the text went from `before` to `after` lines: the lines that changed are those between the common head and
 * tail. A note above them stays, one below moves by the lines added or removed, and one whose first line was edited stays on
 * it and takes its new text as key. With no `before` (a load, a reopen) each is found by its key (`reanchor`). The same list
 * when nothing moved.
 */
export function followLines(notes: readonly Note[], before: readonly string[] | null, after: readonly string[]): readonly Note[] {
  let out: readonly Note[];
  if (before === null) out = reanchor(notes, after);
  else {
    let head = 0;
    while (head < before.length && head < after.length && before[head] === after[head]) head++;
    let tail = 0;
    while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
    const changed = { head, oldEnd: before.length - tail, newEnd: after.length - tail };
    const taken = new Set<number>();
    const turn = turnOf(before, after, changed);
    out = notes.map((n) => followOne(n, changed, before, after, taken, turn));
  }
  return out.every((n, i) => n === notes[i]) ? notes : out;
}

/** Where an old line went when two neighbouring parts traded places, or -1 when it was not among them. */
type Turn = (line: number) => number;

const blanksAtEnd = (lines: readonly string[], from: number, to: number): number => {
  let t = 0;
  while (to - t > from && lines[to - 1 - t] === '') t++;
  return t;
};

/**
 * Whether the changed lines are two parts trading places (a section move): the lines [head, oldEnd) of `before` are A then B,
 * and those of `after` are B then A, or B, A's line endings, A's text, B's line endings (the join of a move that ends the
 * file). Twin lines inside the parts (a code fence, `---`) cannot tell by their text which one a note was on; the trade does.
 * Null when the change is no trade.
 */
function turnOf(before: readonly string[], after: readonly string[], c: { readonly head: number; readonly oldEnd: number; readonly newEnd: number }): Turn | null {
  if (c.newEnd - c.head !== c.oldEnd - c.head || c.oldEnd - c.head < 2) return null;
  const tail = before.length - c.oldEnd;
  // The two parts may share their first or last lines (a blank, a fence): those were trimmed as unchanged, so take them back.
  for (let eh = 0; eh <= Math.min(c.head, EXTEND); eh++) {
    for (let et = 0; et <= Math.min(tail, EXTEND); et++) {
      const t = tradeOf(before, after, c.head - eh, c.oldEnd + et);
      if (t) {
        const lo = c.head - eh;
        const hi = c.oldEnd + et;
        return (line) => (line >= lo && line < hi ? lo + t(line - lo) : -1);
      }
    }
  }
  return null;
}

/** How many lines of the unchanged head and tail are taken back to find the two parts of a trade. */
const EXTEND = 8;

/** The trade of the two parts of lines [from, to), or null. */
function tradeOf(before: readonly string[], after: readonly string[], from: number, to: number): Turn | null {
  const len = to - from;
  const first = after[from];
  let tried = 0;
  // scale: at most a few candidate splits are tried, each a pass that stops at its first mismatch
  for (let k = 1; k < len && tried < 8; k++) {
    if (before[from + k] !== first) continue;
    tried++;
    const at = (i: number): string | undefined => before[from + i];
    const now = (i: number): string | undefined => after[from + i];
    const rest = len - k;
    let plain = true;
    for (let i = 0; i < len && plain; i++) plain = now(i) === (i < rest ? at(k + i) : at(i - rest));
    if (plain) return (i) => (i < k ? i + rest : i - k);
    const ta = blanksAtEnd(before, from, from + k);
    const tb = blanksAtEnd(before, from + k, to);
    const bodyB = rest - tb;
    const bodyA = k - ta;
    if (bodyA <= 0 || bodyB <= 0) continue;
    let joined = true;
    for (let i = 0; i < len && joined; i++) {
      const src = i < bodyB ? at(k + i) : i < bodyB + ta ? '' : i < bodyB + ta + bodyA ? at(i - bodyB - ta) : '';
      joined = now(i) === src;
    }
    if (joined) return (i) => (i < bodyA ? i + bodyB + ta : i < k ? i - bodyA + bodyB : i - k < bodyB ? i - k : i - k + ta + bodyA);
  }
  return null;
}

/**
 * The line of `after` in [from, to) that reads `key`, the one nearest `near`, a line not yet `taken` by a twin first; -1 when
 * none does.
 */
function nearestKey(after: readonly string[], key: string, from: number, to: number, near: number, taken?: ReadonlySet<number>): number {
  let best = -1;
  let free = -1;
  for (let i = from; i < to; i++) {
    if (after[i] !== key) continue;
    if (best < 0 || Math.abs(i - near) < Math.abs(best - near)) best = i;
    if (!taken?.has(i) && (free < 0 || Math.abs(i - near) < Math.abs(free - near))) free = i;
  }
  return free >= 0 ? free : best;
}

/**
 * One note through one change: lines [head, oldEnd) of the old text became [head, newEnd) of `after`. A note whose line was
 * deleted outright keeps its key and waits on the line above (an orphan: its line no longer reads its key); it takes its line
 * again when the key comes back among the changed lines (an undo, an outside change and back). A note whose line is among
 * those changed follows its key to where that line went (a reorder), and only a line edited in place takes its new text as key.
 */
function followOne(n: Note, c: { readonly head: number; readonly oldEnd: number; readonly newEnd: number }, before: readonly string[], after: readonly string[], taken: Set<number>, turn: Turn | null): Note {
  if (n.address !== undefined) return n;
  const span = n.l1 - n.l0;
  const orphan = before[n.l0] !== n.key;
  // A trade of two parts says where each line went, which its text alone cannot when the line is repeated.
  const to = turn && !orphan ? turn(n.l0) : -1;
  if (to >= 0) {
    const at = to;
    if (after[at] === n.key && !taken.has(at)) {
      taken.add(at);
      return at === n.l0 ? n : { ...n, l0: at, l1: Math.min(at + span, after.length) };
    }
  }
  // A blank key matches any blank line, however far: such an orphan waits where it is.
  if (orphan) {
    const at = n.key === '' ? -1 : nearestKey(after, n.key, c.head, c.newEnd, n.l0, taken);
    if (at >= 0) {
      taken.add(at);
      return { ...n, l0: at, l1: Math.min(at + span, after.length) };
    }
  } else if (n.l1 <= c.head) return n;
  const delta = c.newEnd - c.oldEnd;
  const last = Math.max(0, after.length - 1);
  if (n.l0 >= c.oldEnd) return delta === 0 ? n : { ...n, l0: n.l0 + delta, l1: n.l1 + delta };
  if (orphan && n.l1 <= c.head) return n;
  let l0 = n.l0;
  let key = n.key;
  let moved = false;
  if (n.l0 >= c.head) {
    const at = nearestKey(after, n.key, c.head, c.newEnd, n.l0, taken);
    if (at >= 0) {
      l0 = at;
      moved = at !== n.l0;
      if (moved) taken.add(at);
    }
    else if (c.newEnd === c.head) l0 = Math.max(0, Math.min(n.l0, c.head - 1, last));
    else {
      // Edited in place, split or replaced: it stays on the nearest line and takes that line's text, unless it was already waiting.
      l0 = Math.max(0, Math.min(n.l0, c.newEnd - 1, last));
      if (!orphan) key = after[l0] ?? '';
    }
  }
  // A note that moved by its key keeps its own span; one that stayed grows or shrinks with the change.
  const end = moved ? l0 + span : n.l1 >= c.oldEnd ? n.l1 + delta : Math.min(span + l0, c.newEnd);
  const l1 = Math.max(l0 + 1, Math.min(end, after.length));
  return l0 === n.l0 && l1 === n.l1 && key === n.key ? n : { ...n, l0, l1, key };
}

/**
 * The notes in line order, one per first line (a later write on the same line replaces the earlier). Given `replacing`, the
 * note an edit opened (kept by identity), only that one is replaced, so two notes that came to share a spot stay two.
 */
export function putNote(notes: readonly Note[], note: Note, replacing?: Note): Note[] {
  const rest = notes.filter((n) => (replacing ? n !== replacing : !sameSpot(n, note)));
  if (note.text.trim() !== '') rest.push(note);
  return rest.sort((a, b) => a.l0 - b.l0 || (a.address ?? '').localeCompare(b.address ?? ''));
}

/**
 * Which note a click opens: a stored note opens that very one (by identity, so a twin on the same line stays itself); only a
 * new one at a spot finds the stored note there. `held` says the opened note is a stored one.
 */
export function openNote(kept: readonly Note[], note: Note): { note: Note; held: boolean } {
  const held = kept.includes(note) ? note : kept.find((n) => sameSpot(n, note));
  return { note: held ?? note, held: held !== undefined };
}

/** The notes after an edit is kept: the opened stored note is the one replaced (by identity); a new note replaces by spot. */
export function keepNote(kept: readonly Note[], opened: Note, held: boolean, text: string): Note[] {
  return putNote(kept, { ...opened, text: text.trim() }, held ? opened : undefined);
}
