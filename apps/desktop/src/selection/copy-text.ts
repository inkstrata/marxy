// DOM selection text for copy: marker glyphs and the long-line elision note are display-only.
// A range is copied into an inert document, never cloned in the page's own: a clone made there is a live
// element, and an image clone fetches its source again.

// A diagram copies as its source: its drawing and its note are the page's own (render/diagram.ts).
const SKIP = new Set(['marxy-elided', 'marxy-invisible-glyph', 'marxy-link-dest', 'marxy-link-host-label', 'marxy-log-hidden-run', 'marxy-diagram', 'marxy-diagram-note', 'marxy-note-margin', 'marxy-note-here']);

// What the page does not show: a folded or set-aside block, the log filter's hidden lines, the explanation card a page
// opens with and the gutter's numbers. `textFromRange` leaves them out; the code mapping below needs them in.
const HIDDEN_ON_PAGE = new Set(['marxy-fold-out', 'marxy-focus-out', 'marxy-log-hidden-text', 'marxy-log-hidden-piece', 'marxy-account', 'marxy-reading-head', 'marxy-verse-no', 'marxy-written-no', 'marxy-lines-no', 'marxy-table-lens-spacer']);
const FOLD_CLASSES = new Set(['marxy-fold-out', 'marxy-focus-out']);
/** An element that is one line of the page: the text after it starts a new line. */
const LINE_CLASSES = ['marxy-verse-line', 'marxy-written-line', 'marxy-lines-row'];
const TABLE_PARTS = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr']);

import { pendingBlocks } from '../render/progressive.ts';
import { rowsViewIn } from '../view/reading-rows.ts';

let inertDoc: Document | null = null;

/** A document with no browsing context: nothing made in it loads, runs or lays out. */
export function inertDocument(): Document {
  inertDoc ??= document.implementation.createHTMLDocument('');
  return inertDoc;
}

/**
 * The part of `range` as a fragment of the inert document: nodes are imported into it, never cloned in the page. Only
 * the nodes on the paths down to the range's two ends are partly in it; every other node between them is wholly in and
 * is imported with all it holds, so the copy costs what the selected nodes do (testing each node against the range
 * made a select-all of a long page cost more than twice as much for twice the text).
 *
 * A range over the whole of an article whose long document is still mounting takes the rest of the document too
 * (`appendRest`). `exact` takes the range as it is: for a caller that made the range itself, after the whole document
 * mounted (Export), where a range over the first block alone would otherwise read as select all.
 */
export function cloneRangeInert(range: Range, exact = false): DocumentFragment {
  const target = inertDocument();
  const out = target.createDocumentFragment();
  const { startContainer, startOffset, endContainer, endOffset } = range;
  const root = range.commonAncestorContainer;
  const textPart = (node: CharacterData): string => {
    const end = node === endContainer ? endOffset : node.data.length;
    const start = node === startContainer ? startOffset : 0;
    return node.data.slice(start, end);
  };
  // The child of each node on the path from `root` down to an end, keyed by that node.
  const pathTo = (container: Node): Map<Node, Node> => {
    const path = new Map<Node, Node>();
    for (let n: Node = container; n !== root && n.parentNode; n = n.parentNode) path.set(n.parentNode, n);
    return path;
  };
  const startPath = pathTo(startContainer);
  const endPath = pathTo(endContainer);
  const indexIn = (parent: Node, child: Node): number => Array.prototype.indexOf.call(parent.childNodes, child);
  /** `node`, which an end lies in or under, with the part of it the range holds. */
  const copyPart = (node: Node, into: Node): void => {
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
      into.appendChild(target.createTextNode(textPart(node as CharacterData)));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    const el = node === root && into === out ? out : into.appendChild(target.importNode(node, false));
    const kids = node.childNodes;
    const fromChild = startPath.get(node);
    const toChild = endPath.get(node);
    const from = node === startContainer ? startOffset : fromChild ? indexIn(node, fromChild) : 0;
    const to = node === endContainer ? endOffset : toChild ? indexIn(node, toChild) + 1 : kids.length;
    for (let i = from; i < to && i < kids.length; i += 1) {
      const kid = kids[i]!;
      if (kid === fromChild || kid === toChild) copyPart(kid, el);
      else if (kid.nodeType === Node.TEXT_NODE || kid.nodeType === Node.ELEMENT_NODE) el.appendChild(target.importNode(kid, true));
    }
  };
  if (root.nodeType === Node.TEXT_NODE) out.appendChild(target.createTextNode(textPart(root as CharacterData)));
  else copyPart(root, out);
  if (!exact) {
    appendRest(range, root, out, target);
    fillRows(range, root, out, target);
  }
  return out;
}

/** Whether `range` holds the first character of `article`'s text. */
function holdsStart(range: Range, article: HTMLElement): boolean {
  const walker = article.ownerDocument.createTreeWalker(article, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode() as Text | null;
  while (node !== null && node.data.trim() === '') node = walker.nextNode() as Text | null;
  return node !== null && range.comparePoint(node, node.data.search(/\S/)) === 0;
}

/**
 * Whether `range` is select all: from the first character of `article`'s text to the article itself. A drag or
 * Shift-click that ends in its text, even on its last drawn character, is the passage the reader chose and takes nothing
 * more. (The end's offset is not checked: blocks appended since the selection was made leave it short of the article's
 * present count.)
 */
export function selectsAll(range: Range, article: HTMLElement): boolean {
  return range.endContainer === article && holdsStart(range, article);
}

/**
 * Select all over a reading table drawn in part: the rows off the page are not in the copy of it, so the table's body in
 * the copy is made again from every row of the view, as Copy as markdown reads them from the bytes.
 */
function fillRows(range: Range, root: Node, out: DocumentFragment, target: Document): void {
  const element = root instanceof Element ? root : root.parentElement;
  const article = element?.closest<HTMLElement>('.marxy-article') ?? element?.querySelector<HTMLElement>('.marxy-article') ?? null;
  if (!article || !selectsAll(range, article)) return;
  const view = rowsViewIn(article);
  if (!view?.windowed()) return;
  const body = out.querySelector('.marxy-records .marxy-reading-table tbody');
  if (!body) return;
  body.replaceChildren(view.allRowsIn(target));
}

/**
 * The rest of the document after a range from the start of an article to its end (select all) while the article's
 * long document is still mounting: the blocks appended since the range was made (a selection the reader took to the
 * end of the page ends at the article itself, at the count of blocks it then held) and the blocks still to be appended
 * (`pendingBlocks`). Select all then Copy copies the document, not the part of it drawn when it was selected.
 */
function appendRest(range: Range, root: Node, out: DocumentFragment, target: Document): void {
  const element = root instanceof Element ? root : root.parentElement;
  const article = element?.closest<HTMLElement>('.marxy-article') ?? element?.querySelector<HTMLElement>('.marxy-article') ?? null;
  if (!article) return;
  const pending = pendingBlocks(article);
  const { endContainer, endOffset } = range;
  const grown = endContainer === article && endOffset < article.childNodes.length;
  if (!pending && !grown) return;
  if (!selectsAll(range, article)) return;
  if (grown) for (let i = endOffset; i < article.childNodes.length; i += 1) out.appendChild(target.importNode(article.childNodes[i]!, true));
  if (!pending) return;
  // A reading set in runs appends its runs inside its root: they go inside the root's copy.
  let into: Node = out;
  if (pending.classList.contains('marxy-reading-runs')) {
    for (let n: Node | null = out.lastChild; n instanceof Element; n = n.lastChild) {
      if (n.classList.contains('marxy-reading-runs')) {
        into = n;
        break;
      }
    }
  }
  for (const child of pending.childNodes) into.appendChild(target.importNode(child, true));
}

/**
 * The text of a range as the page shows it: what is folded, filtered out or only drawn beside the words (the page's
 * note, the line numbers) is left out, a line of a lines page and a row of a table each end in a newline and a cell
 * is set off from the next by a tab. `folds: 'open'` keeps folded sections, for an export that opens them.
 */
export function textFromRange(range: Range, exact = false, folds: 'shown' | 'open' = 'shown'): string {
  return textFromFragment(cloneRangeInert(range, exact), folds);
}

/** The page's own text of a range, hidden parts and all: the text the code mapping counts offsets in. */
function pageText(range: Range): string {
  return textFromFragment(cloneRangeInert(range), null);
}

/**
 * What the front-matter head does not show and so does not copy: every key and every row but the byline's (with the
 * newline after each), and a byline value's one pair of outer quotes.
 */
function hiddenInHead(el: Element): boolean {
  if (el.getAttribute('data-marxy-fm-part') === 'quote') return true;
  if (el.parentElement?.getAttribute('data-marxy-fm-part') !== 'head') return false;
  return el.localName === 'dt' || el.getAttribute('data-marxy-fm-part') !== 'byline';
}

/** Text for the clipboard from a DOM selection; invisible marker labels are omitted. */
export function textFromDomSelection(sel: Selection): string {
  if (sel.rangeCount === 0) return '';
  return textFromRange(sel.getRangeAt(0));
}

/** `shown` null: the page's text as it is in the DOM; else as shown, with folded sections kept or not. */
function textFromFragment(root: DocumentFragment | Node, shown: 'shown' | 'open' | null): string {
  const parts: string[] = [];
  let afterLabel = false;
  let last = '';
  const push = (text: string): void => {
    if (text === '') return;
    parts.push(text);
    last = text;
  };
  const lineBreak = (): void => {
    if (parts.length > 0 && !last.endsWith('\n')) push('\n');
  };
  const walk = (node: Node): void => {
    const skipNewline = afterLabel;
    afterLabel = false;
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      for (const cls of el.classList) {
        if (SKIP.has(cls)) return;
        if (shown !== null && HIDDEN_ON_PAGE.has(cls) && !(shown === 'open' && FOLD_CLASSES.has(cls))) return;
      }
      if (shown !== null) {
        if (el.localName === 'button') return;
        if (LINE_CLASSES.some((c) => el.classList.contains(c)) || el.localName === 'tr') lineBreak();
        else if ((el.localName === 'td' || el.localName === 'th') && el.previousElementSibling !== null) push('\t');
      }
      if (hiddenInHead(node as Element)) {
        afterLabel = (node as Element).localName !== 'span';
        return;
      }
    }
    if (node.nodeType === Node.TEXT_NODE) {
      if (skipNewline && (node.textContent ?? '').trim() === '') return;
      // The markup's own whitespace between a table's rows and cells is not the table's text.
      if (shown !== null && node.parentElement && TABLE_PARTS.has(node.parentElement.localName) && (node.textContent ?? '').trim() === '') return;
      push(node.textContent ?? '');
      return;
    }
    for (const child of node.childNodes) walk(child);
  };
  walk(root);
  return parts.join('');
}

const RUN_PIECE = 'pre.marxy-run > code';

const FENCE_CODE = 'pre:not(.marxy-run) > code[data-marxy-s]';

/**
 * The one Markdown code fence a selection lies wholly inside, as a one-piece list for `codeRunSourceText`'s
 * mapping, else none: a selection that takes any prose, another block or a second fence copies the page's text. The
 * fence's bytes must be its page text's source: a fence in a quote or a list item has its container's marks between
 * its lines, and an indented block loses its indent on the page, so those are left to the page's text.
 */
function fenceCode(range: Range, article: HTMLElement, bytes: Uint8Array): HTMLElement[] {
  const fences = [...article.querySelectorAll<HTMLElement>(FENCE_CODE)].filter((code) => range.intersectsNode(code));
  const code = fences[0];
  if (!code) return [];
  const whole = document.createRange();
  whole.selectNodeContents(code);
  const inside = range.cloneRange();
  if (range.compareBoundaryPoints(Range.START_TO_START, whole) < 0) inside.setStart(code, 0);
  if (range.compareBoundaryPoints(Range.END_TO_END, whole) > 0) inside.setEnd(code, code.childNodes.length);
  // Anything the selection holds besides this fence's text (prose, a second fence) makes the two differ.
  if (pageText(inside) !== pageText(range)) return [];
  const start = Number(code.dataset.marxyS);
  const end = Number(code.dataset.marxyE);
  if (!Number.isInteger(start) || !Number.isInteger(end) || end > bytes.length || start > end) return [];
  const source = new TextDecoder('utf-8', { fatal: false, ignoreBOM: true }).decode(bytes.subarray(start, end));
  const asPage = (text: string): string => text.replace(/\r\n?/g, '\n').replaceAll('\0', '\uFFFD').replace(/\n$/, '');
  return asPage(source) === pageText(whole).replace(/\n$/, '') ? [code] : [];
}

/**
 * The source text of `range` when it touches a code file's pieces, else null: the file's own bytes between
 * the two ends of the selection, line endings as they are, not the page's text. The page's text is a poorer copy
 * of the file: the HTML parser turned a CRLF into LF, and the pieces are separate blocks with a break between
 * them. A piece's page text is its source text with each line ending (CRLF, CR or LF) as one newline and each NUL as
 * U+FFFD, so an offset in one maps to the other; the selection's ends are found by that map. `bytes` are those the
 * page was set from. Failing that, a selection wholly inside one Markdown code fence is that fence's piece.
 */
export function codeRunSourceText(range: Range, article: HTMLElement, bytes: Uint8Array): string | null {
  const runPieces = [...article.querySelectorAll<HTMLElement>(RUN_PIECE)].filter((code) => range.intersectsNode(code));
  const pieces = runPieces.length > 0 ? runPieces : fenceCode(range, article, bytes);
  if (pieces.length === 0) return null;
  // A fence's last line ending is a character the reader can select, so a fence's selection ends where it ends.
  const exactEnd = runPieces.length === 0;
  const decoder = new TextDecoder('utf-8', { fatal: false, ignoreBOM: true });
  const out: string[] = [];
  for (const code of pieces) {
    // A piece the log filter hides whole is not on the page: a copy of what is shown has none of it.
    if (code.parentElement?.classList.contains('marxy-log-hidden-piece')) continue;
    const start = Number(code.dataset.marxyS);
    const end = Number(code.dataset.marxyE);
    if (!Number.isInteger(start) || !Number.isInteger(end) || end > bytes.length || start > end) return null;
    const source = decoder.decode(bytes.subarray(start, end));
    // The page index of every source index: a CRLF is one newline, so the index does not move on its LF.
    const pageAt: number[] = [];
    let page = 0;
    for (let i = 0; i < source.length; i++) {
      pageAt.push(page);
      if (!(source[i] === '\n' && source[i - 1] === '\r')) page++;
    }
    pageAt.push(page);
    const whole = document.createRange();
    whole.selectNodeContents(code);
    const upTo = (boundary: 'start' | 'end'): number => {
      const part = document.createRange();
      part.setStart(code, 0);
      if (boundary === 'start') part.setEnd(range.startContainer, range.startOffset);
      else part.setEnd(range.endContainer, range.endOffset);
      return pageText(part).length;
    };
    const from = range.compareBoundaryPoints(Range.START_TO_START, whole) <= 0 ? 0 : upTo('start');
    // The piece's last line ending is the break to the next piece and is not always on the page, so a selection that
    // reaches the end of the piece's text takes it.
    const after = document.createRange();
    after.setStart(range.endContainer, range.endOffset);
    after.setEnd(code, code.childNodes.length);
    const reachesEnd = range.compareBoundaryPoints(Range.END_TO_END, whole) >= 0 || (!exactEnd && /^\n?$/.test(pageText(after)));
    const to = reachesEnd ? Number.POSITIVE_INFINITY : upTo('end');
    // The first source index at or after each page index; past the end of the source is the end of it.
    // A page index just past a newline is just past the whole CRLF in the source, not between its CR and its LF.
    const sourceIndex = (p: number): number => {
      // `pageAt` never decreases: the first index at or after `p` by bisection (a log piece has thousands of lines).
      let low = 0;
      let high = pageAt.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (pageAt[mid]! >= p) high = mid;
        else low = mid + 1;
      }
      if (low === pageAt.length) return source.length;
      return source[low] === '\n' && source[low - 1] === '\r' ? low + 1 : low;
    };
    const first = sourceIndex(from);
    const last = to === Number.POSITIVE_INFINITY ? source.length : sourceIndex(to);
    out.push(withoutHiddenRuns(code, source, first, last, sourceIndex));
  }
  return out.join('');
}

/** How much of the page's copy text a node holds: what `textFromFragment` would keep of it. */
function pageLength(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) return (node as Text).data.length;
  if (node.nodeType !== Node.ELEMENT_NODE) return 0;
  for (const cls of (node as Element).classList) if (SKIP.has(cls)) return 0;
  let n = 0;
  for (const child of node.childNodes) n += pageLength(child);
  return n;
}

/**
 * `source` from `first` to `last`, less the runs of lines the log filter hides in `code`. A copy takes what the
 * reader sees as well as the bytes of it: a selection from the first line to the last of a filtered log is the lines
 * shown, each as the file has it, and not the thousands between. A hidden run is one element holding its lines' text and
 * newlines (`kinds/log-view.ts`), so it is a range of the page's text, and that maps to the source like any other.
 */
function withoutHiddenRuns(code: HTMLElement, source: string, first: number, last: number, sourceIndex: (page: number) => number): string {
  if (code.querySelector('.marxy-log-hidden-text') === null) return source.slice(first, last);
  const kept: string[] = [];
  let from = first;
  let at = 0;
  for (const child of code.childNodes) {
    const length = pageLength(child);
    if (child instanceof Element && child.classList.contains('marxy-log-hidden-text')) {
      const start = Math.max(sourceIndex(at), first);
      const end = Math.min(sourceIndex(at + length), last);
      if (end > start) {
        if (start > from) kept.push(source.slice(from, start));
        from = Math.max(from, end);
      }
    }
    at += length;
  }
  if (last > from) kept.push(source.slice(from, last));
  return kept.join('');
}
