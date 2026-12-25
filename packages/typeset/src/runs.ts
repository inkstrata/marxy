// Step 1: a paragraph's inline content as the pieces a line breaker
// sees. A piece is text between two break opportunities; between pieces is either a space (glue)
// or the point after an explicit hyphen or dash (a penalty). Positions are kept as (text node,
// offset) so a chosen break can be applied to the DOM exactly where it was measured.

/** A contiguous run of one piece's characters inside one text node, `[start, end)` in UTF-16. */
export interface Segment {
  readonly node: Text;
  readonly start: number;
  readonly end: number;
}

export interface Piece {
  readonly kind: 'piece';
  readonly segments: readonly Segment[];
  readonly text: string;
}

/** A collapsible whitespace run; `offset` is its first character, the one the engine keeps. */
export interface Space {
  readonly kind: 'space';
  readonly node: Text;
  readonly offset: number;
}

/** A break opportunity after an explicit hyphen or dash; `offset` is just past the dash. */
export interface DashBreak {
  readonly kind: 'dash';
  readonly node: Text;
  readonly offset: number;
}

/** A hyphenation point inside a word; `offset` is where the word splits if this break is taken. */
export interface HyphenBreak {
  readonly kind: 'hyphen';
  readonly node: Text;
  readonly offset: number;
}

export type Token = Piece | Space | DashBreak | HyphenBreak;

const COLLAPSIBLE = new Set([' ', '\n', '\t', '\r', '\f']);
const DASHES = new Set(['-', '–', '—']);
/** Text out of the line, in the margin or out of sight: it takes no room in it, so it is no part of what a line holds. */
export const HUNG = '.marxy-hung';
/** What follows the hyphen of an id, a date or a range: a number, after one or two groups of capitals or none. */
const NUMBERED = /^(?:[A-Z]{1,8}-?){0,2}\d/;
/** As much text as NUMBERED can need. */
const NUMBERED_CHARS = 20;

/** Whether the dash `text` ends with is inside an id, a date or a range; what follows it starts at `next` of `all`. */
const joinsNumber = (text: string, dash: string, all: string, next: number): boolean =>
  dash !== '—' && /[\p{Lu}\p{Nd}]$/u.test(text.slice(-3, -1)) && NUMBERED.test(all.slice(next, next + NUMBERED_CHARS));

/**
 * Tokens for `p`'s inline content, in document order. Text inside `code`, `kbd` and math is one
 * unbreakable piece with its neighbours: a code span never breaks inside itself. Nor does an id, a date or a range at its
 * hyphen (`MT-02`, `REL-WIN-12b`, `2026-11-26`, `221-229`): one that stands after a digit or a capital and before a number.
 * Leading and trailing whitespace makes no token, so the stream starts and ends with a piece.
 */
export function collectTokens(p: HTMLElement): Token[] {
  const tokens: Token[] = [];
  let segments: Segment[] = [];
  let text = '';
  let space: Space | null = null;
  let dash: DashBreak | null = null;
  const close = (): void => {
    if (segments.length === 0) return;
    tokens.push({ kind: 'piece', segments, text });
    segments = [];
    text = '';
  };
  const all = p.textContent ?? '';
  let from = 0;
  let before = 0;
  const walker = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node !== null; node = walker.nextNode() as Text | null) {
    const data = node.data;
    from = before;
    before += data.length;
    if (node.parentElement?.closest(HUNG) !== null) continue;
    const verbatim = node.parentElement?.closest('code, kbd, .marxy-math-inline') !== null;
    for (let i = 0; i < data.length; i++) {
      const ch = data[i]!;
      if (!verbatim && COLLAPSIBLE.has(ch)) {
        close();
        dash = null;
        if (space === null && tokens.length > 0) space = { kind: 'space', node, offset: i };
        continue;
      }
      if (space !== null) {
        tokens.push(space);
        space = null;
      }
      if (dash !== null) {
        close();
        tokens.push(dash);
        dash = null;
      }
      const last = segments[segments.length - 1];
      if (last !== undefined && last.node === node && last.end === i) segments[segments.length - 1] = { node, start: last.start, end: i + 1 };
      else segments.push({ node, start: i, end: i + 1 });
      text += ch;
      if (!verbatim && DASHES.has(ch) && /[\p{L}\p{N}]$/u.test(text.slice(-3, -1)) && !joinsNumber(text, ch, all, from + i + 1)) dash = { kind: 'dash', node, offset: i + 1 };
    }
  }
  close();
  return tokens;
}
