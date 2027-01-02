// The DOM half of Rendered find's index: the article's text
// nodes, in order, as the strings `buildTextIndex` concatenates, and the way back from an offset
// pair in that text to a DOM Range.
//
// What is in the index is what the reader reads, by one rule: a subtree that is not the document's
// visible reading text is skipped whole (`NON_CONTENT`). That is anything the page does not draw
// (`[hidden]`, `<template>`, `aria-hidden`, which is how Marxy marks display-only text such as a link's
// hidden destination), KaTeX's layout glyphs (`.katex`, not the TeX source), the part of a long code line
// the page elides and the note about it (`.marxy-line-omitted`, `.marxy-elided`), Marxy's own labels
// (a link's host label, an invisible-character marker's hex label `.marxy-invisible-glyph`), and the
// typesetter's and the page's controls. The byte itself (`.marxy-invisible-byte`) is in: a zero-width or bidi control splits
// what it sits in, so a query typed across it does not match, and the marker that shows it is there
// is drawn beside the word. A match that touches such a byte is widened to the whole marker, so a
// highlight never sits, zero-width, on a character the reader cannot see.
//
// Ranges are resolved from a fresh walk every time: the typesetter splits text nodes in the
// background (packages/typeset/src/apply.ts), so a stored node reference may point at half a node.

import { buildTextIndex, type PieceOffset, type Span, type TextIndex } from './text-index.ts';

/** Elements whose text is not the document's visible reading text: their whole subtree is skipped. */
export const NON_CONTENT = [
  '[hidden]', '[aria-hidden="true"]:not(.marxy-invisible-byte)', 'template', 'script', 'style', 'button', 'input', 'select', 'textarea',
  '.katex',
  // A diagram's drawing and its note are the page's; find reads the diagram's source, which stays beside them.
  '.marxy-diagram', '.marxy-diagram-note', '.marxy-note-margin', '.marxy-note-here',
  // The reader's own margin notes: kept beside the file, never its text.
  '.marxy-mnote',
  // The lines a name cites, unfolded below it: another file's text.
  '.marxy-cited',
  '.marxy-elided', '.marxy-line-omitted', '.marxy-link-dest', '.marxy-link-host-label', '.marxy-invisible-glyph',
  '.marxy-notices', '.marxy-notice', '.marxy-find-slot',
  // The front matter's keys, its rows other than the byline's and a byline value's quotes are not drawn, so none is
  // what the reader reads; Source still finds them in the bytes.
  '.marxy-article > dl[data-marxy-fm-part="head"] > :is(dt, dd:not([data-marxy-fm-part="byline"]))',
  '.marxy-article > dl[data-marxy-fm-part="head"] [data-marxy-fm-part="quote"]',
  // A log the level filter is on: the lines it hides are not read, and neither are the words that stand for them.
  '.marxy-log-hidden-text', '.marxy-log-hidden-piece', '.marxy-log-hidden-run',
].join(', ');
/** The runs of a log the level filter hides, and the pieces it hides whole. */
const FILTERED_OUT = '.marxy-log-hidden-text, .marxy-log-hidden-piece';
/** What `NON_CONTENT` skips, less the filter's own hiding: the text a hidden run holds is still the file's. */
const STILL_SKIPPED = NON_CONTENT.split(', ').filter((s) => !s.startsWith('.marxy-log-hidden')).join(', ');

/** The text the level filter hides in the article, as pieces: what a match there is in, for the count of matches find cannot show. */
export function hiddenText(article: HTMLElement): string[] {
  const pieces: string[] = [];
  for (const holder of article.querySelectorAll<HTMLElement>(FILTERED_OUT)) {
    const walker = article.ownerDocument.createTreeWalker(holder, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        return (node as Element).matches(STILL_SKIPPED) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      },
    });
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) pieces.push((node as Text).data);
  }
  return pieces;
}

/** The marker around an invisible character: a match touching its byte covers all of it. */
const INVISIBLE = '.marxy-invisible';

export interface CollectedText {
  readonly pieces: string[];
  readonly nodes: Text[];
}

export function collectText(article: HTMLElement, into?: CollectedText): CollectedText {
  const pieces: string[] = into?.pieces ?? [];
  const nodes: Text[] = into?.nodes ?? [];
  const walker = article.ownerDocument.createTreeWalker(article, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
      return (node as Element).matches(NON_CONTENT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
    },
  });
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node as Text;
    nodes.push(text);
    pieces.push(text.data);
  }
  return { pieces, nodes };
}

/** Where an offset of a walk's text is: the text node and the offset in it, and whether that node is in the page. */
export interface Where {
  readonly node: Text;
  readonly offset: number;
  /** False in a block a long document has not appended yet (an inert node: no place on screen, no Range there). */
  readonly inPage: boolean;
}

/** What one find pass reads: the page's text, and the way back from an offset in it to a node. */
export interface Walked {
  readonly index: { readonly text: string; readonly separators?: readonly number[] };
  /**
   * The node holding `offset`. An offset on a boundary belongs to the later node (a match start), or with `end` to the
   * end of the earlier non-empty one, so a match never reaches into the next node (which may be in the next block).
   * Null when the walk has no text there.
   */
  at(offset: number, end: boolean): Where | null;
}

/** The end bias, kept here rather than in the pure index: a boundary offset ends in the earlier non-empty piece. */
function locateEnd(pieces: readonly string[], index: TextIndex, offset: number): PieceOffset {
  const at = index.locate(offset);
  if (at.offset !== 0 || offset <= 0) return at;
  for (let piece = at.piece - 1; piece >= 0; piece -= 1) {
    const length = pieces[piece]!.length;
    if (length > 0) return { piece, offset: length };
  }
  return at;
}

/**
 * Places an offset of a run of text nodes: `pieces` are the nodes' strings, `index` is built over them. `inPage` says
 * whether the nodes are in the page.
 */
export function whereIn(nodes: readonly Text[], pieces: readonly string[], index: TextIndex, offset: number, end: boolean, inPage: boolean): Where | null {
  if (nodes.length === 0) return null;
  const at = end ? locateEnd(pieces, index, offset) : index.locate(offset);
  const node = nodes[at.piece];
  return node ? { node, offset: at.offset, inPage } : null;
}

/** The text of the article's own nodes only: what a viewer's page (a PDF's text layer, a reading) finds in. */
export function walkText(article: HTMLElement): Walked {
  const { nodes, pieces } = collectText(article);
  const index = buildTextIndex(pieces);
  return { index, at: (offset, end) => whereIn(nodes, pieces, index, offset, end, true) };
}

/**
 * Whether the text at `offset` of the walk is in the page now, not in a block still to be appended. A walk kept from
 * before more was appended still answers: an appended node is adopted into the page's document. One that held a name is
 * replaced as its block goes in (names/written.ts), and then `byteAt` has no byte to mount through, nor needs one.
 */
export function inPage(walked: Walked, offset: number): boolean {
  return walked.at(offset, false)?.inPage ?? false;
}

/** The byte where the block holding `offset` of the walk starts: what to mount through to bring it in. */
export function byteAt(walked: Walked, offset: number): number | null {
  const start = walked.at(offset, false)?.node.parentElement?.closest('[data-marxy-s]')?.getAttribute('data-marxy-s');
  return start == null ? null : Number(start);
}

function widenOverInvisibles(range: Range): void {
  const startMarker = range.startContainer.parentElement?.closest(INVISIBLE);
  if (startMarker) range.setStartBefore(startMarker);
  const endMarker = range.endContainer.parentElement?.closest(INVISIBLE);
  if (endMarker) range.setEndAfter(endMarker);
}

/**
 * Points `range` at `span` of the walk's text: false, with `range` untouched, when the span is empty or
 * its pieces are not in the walk. A Range given here is the caller's own, so a window of matches can be
 * re-pointed without making (and leaving for the collector) a new Range each time.
 */
export function placeRange(range: Range, walked: Walked, span: Span): boolean {
  if (span.end <= span.start) return false;
  const start = walked.at(span.start, false);
  const end = walked.at(span.end, true);
  // A match in a block not yet appended has no place in the page.
  if (!start || !end || !start.inPage || !end.inPage) return false;
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  widenOverInvisibles(range);
  return true;
}

function rangeIn(article: HTMLElement, walked: Walked, span: Span): Range | null {
  const range = article.ownerDocument.createRange();
  return placeRange(range, walked, span) ? range : null;
}

/** The Range for `[start, end)` of the article's index text, from a fresh walk; null when empty. */
export function rangeFor(article: HTMLElement, start: number, end: number): Range | null {
  return rangeIn(article, walkText(article), { start, end });
}
