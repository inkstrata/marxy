// What the page of a report gets that no other kind does, put in as its blocks go on the page.
//
// A finding, an item or a heading that opens with an id (`MT-02 [SHOULD] ...`), is told by core's one rule (`leadOf`), which
// the outline asks too: the id goes in a box that hangs in the margin where the bullet was, its separator out of sight, its
// tag in a span of its own. The box is out of the line, so the typesetter leaves it out of the first one (`HUNG`, runs.ts).
//
// In the cells of its tables an id, a date and a name in code stay whole, and a path breaks after a slash and nowhere else: a
// cell is narrow, and the engine breaks at every hyphen, so `MT-02` stood on two lines and `src-tauri` read as two names. A
// paragraph is the typesetter's, which has its own rule.
//
// Classes, spans and `<wbr>`s only: no character is added or taken away, so `textContent`, a copy, find and every byte offset
// are what they were. Marking a page twice marks it once.
import { headingIsFinding, LEAD_CHARS, type Lead, leadOf, listHasFindings } from '@marxy/core';

const NAME_CLASS = 'marxy-name';
/** The longest piece kept whole: a longer one would hold its column open, so its whole run is left to the engine. */
const PIECE_CHARS = 32;
/** A run longer than this is no name and no path; it is left alone, so a cell of any length costs one look. */
const NAME_CHARS = 512;

/** Characters a line may break between without a space: a run of them is a sentence, not a name. */
const UNSPACED = '\\p{sc=Han}\\p{sc=Hira}\\p{sc=Kana}\\p{sc=Hang}\\p{sc=Thai}\\p{sc=Laoo}\\p{sc=Khmr}\\p{sc=Mymr}\\u3000-\\u303f\\uff00-\\uffef';
/** A run with no place to break but the ones judged here; a soft hyphen and a zero-width space are the author's own. */
const RUN = new RegExp(`[^\\s${UNSPACED}\\u00ad\\u200b]+`, 'gu');
const MAY_BREAK = /[-/\u2010\u2013]/;
/** A hyphen inside a run that also holds a digit, or a dot or underscore with a letter after it: `MT-02`, `wide-tables.ts`. */
const JOINED = /[^\s-][-\u2010]\S/;
const NOT_ONLY_WORDS = /\d|[._][\p{L}\p{N}]/u;
const RANGE = /\d\u2013\d/;

/** Content that lays itself out, and a table inside a cell, which is walked on its own. */
const OWN_LINES = 'table, caption, pre, svg, math, .katex, .marxy-math, .marxy-math-inline, .marxy-name';
/** A Markdown page's tables, and not the ones a data part of it is read as, whose cells never wrap. */
const TABLES = 'table:not(.marxy-reading-table, .marxy-tree-table)';

/** The pieces of `run` between which it may break, one when it is kept whole, or null when it is left to the engine. */
export function piecesOf(run: string, inCode: boolean): readonly string[] | null {
  if (run.length > NAME_CHARS) return null;
  const path = run.includes('/');
  if (!path && !RANGE.test(run) && !(inCode ? /-\S/.test(run) : JOINED.test(run) && NOT_ONLY_WORDS.test(run))) return null;
  // Figures alone (`24/12/2026`, `3/4`) are a date or a share, not a path.
  const pieces = path && /\p{L}/u.test(run) ? (run.match(/\/*[^/]+\/*/g) ?? [run]) : [run];
  return pieces.some((piece) => piece.length > PIECE_CHARS) ? null : pieces;
}

function markNames(node: Text): void {
  const data = node.data;
  const inCode = node.parentElement?.closest('code, kbd, samp') != null;
  const doc = node.ownerDocument;
  const out = doc.createDocumentFragment();
  let from = 0;
  for (const m of data.matchAll(RUN)) {
    const pieces = piecesOf(m[0], inCode);
    if (pieces === null) continue;
    if (m.index > from) out.append(data.slice(from, m.index));
    // The break stands between two spans, not inside one: WebKit takes none, a `<wbr>`'s either, where a line may not wrap.
    pieces.forEach((piece, i) => {
      if (i > 0) out.append(doc.createElement('wbr'));
      const name = doc.createElement('span');
      name.className = NAME_CLASS;
      name.textContent = piece;
      out.append(name);
    });
    from = m.index + m[0].length;
  }
  if (from === 0) return;
  if (from < data.length) out.append(data.slice(from));
  node.replaceWith(out);
}

/** A list, and a list item or a heading, set as findings are (base.css). */
const LIST_CLASS = 'marxy-findings';
const FINDING_CLASS = 'marxy-finding';
/** Every span a finding's parts stand in. */
const PARTS = '.marxy-hung, .marxy-id, .marxy-tag';
/** The longest id of a list, or a heading's own, in characters: what the sheet makes the box from. */
const ID_CHARS = '--marxy-id-chars';
/** A list with an id longer than this has its ids at the head of their lines: in the margin they would stand far out. */
const HANG_CHARS = 12;
/** What stands in a line and is no text of it: a line's end, a box, a note's number. */
const IN_LINE = 'br, img, input, svg, video, sup, .marxy-math-inline';
/** What ends the text a block opens with: one of those, or a block inside it. */
const ENDS = `${IN_LINE}, ul, ol, dl, pre, table, blockquote, div, details, hr, h1, h2, h3, h4, h5, h6, .marxy-math`;

interface Opening {
  readonly nodes: readonly Text[];
  readonly lead: Lead | null;
  /** The id is all there is on its line: what follows is a block, or nothing. */
  readonly alone: boolean;
}

/** The text `block` opens with, over the inline elements it stands in, no further than the rule reads, and what the rule says. */
function openingOf(block: Element): Opening {
  const nodes: Text[] = [];
  let text = '';
  let inLine = false;
  const walker = block.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null && text.length < LEAD_CHARS; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      nodes.push(node as Text);
      text += (node as Text).data.slice(0, LEAD_CHARS);
    } else if ((node as Element).matches(ENDS) || (node.nodeName === 'P' && text.trim() !== '')) {
      inLine = (node as Element).matches(IN_LINE);
      break;
    }
  }
  const lead = leadOf(text);
  return { nodes, lead, alone: lead?.alone === true && !inLine };
}

/** The text from `from` to `to` of `nodes` as a node of its own, or null when it does not stand in one of them. */
function cut(nodes: readonly Text[], from: number, to: number): Text | null {
  let start = 0;
  for (const node of nodes) {
    const end = start + node.length;
    if (from < end) {
      if (to > end || to <= from) return null;
      if (to < end) node.splitText(to - start);
      return from > start ? node.splitText(from - start) : node;
    }
    start = end;
  }
  return null;
}

function wrap(node: Text, ...classes: readonly string[]): HTMLElement {
  let inner: HTMLElement | null = null;
  let outer: HTMLElement | null = null;
  for (const name of classes) {
    const span = node.ownerDocument.createElement('span');
    span.className = name;
    if (inner) inner.append(span);
    outer ??= span;
    inner = span;
  }
  node.replaceWith(outer!);
  inner!.append(node);
  return outer!;
}

/** Marks the parts `block` opens with, last first, since each cut leaves the text before it where it was. False: the id stands in no one place. */
function markLead(block: HTMLElement, { nodes, lead, alone }: Opening, hang: boolean): boolean {
  if (lead === null) return false;
  const tag = lead.tag === '' ? null : cut(nodes, lead.tagStart, lead.tagStart + lead.tag.length);
  // A bracket that is the words of a link goes somewhere: it is no tag.
  if (tag !== null && tag.parentElement?.closest('a') === null) wrap(tag, 'marxy-tag');
  const separator = hang && lead.separatorEnd > lead.idEnd ? cut(nodes, lead.idEnd, lead.separatorEnd) : null;
  const id = cut(nodes, lead.idStart, lead.idEnd);
  if (id === null) return false;
  // A float gives its line no height: an id with nothing after it is in the line, which it then holds open (base.css).
  const hung = alone ? 'marxy-hung marxy-alone' : 'marxy-hung';
  if (separator !== null) wrap(separator, `${hung} marxy-separator`, 'marxy-id');
  if (hang) wrap(id, separator === null ? hung : `${hung} marxy-joined`, 'marxy-id');
  else wrap(id, 'marxy-id');
  block.classList.add(FINDING_CLASS);
  return true;
}

function markList(list: HTMLElement): void {
  const items: HTMLElement[] = [];
  for (const item of list.children) {
    if (item.classList.contains(FINDING_CLASS)) return;
    if (item.nodeName === 'LI') items.push(item as HTMLElement);
  }
  const openings = items.map(openingOf);
  if (!listHasFindings(openings.map(({ lead }) => lead)) || list.closest('.marxy-part') !== null) return;
  let longest = 0;
  for (const { lead } of openings) longest = Math.max(longest, lead?.id.length ?? 0);
  const hang = longest <= HANG_CHARS;
  let marked = false;
  openings.forEach((opening, i) => {
    marked = markLead(items[i]!, opening, hang) || marked;
  });
  if (!marked || !hang) return;
  list.classList.add(LIST_CLASS);
  list.style.setProperty(ID_CHARS, String(longest));
}

function markHeading(heading: HTMLElement): void {
  if (heading.classList.contains(FINDING_CLASS)) return;
  const opening = openingOf(heading);
  if (!headingIsFinding(Number(heading.nodeName[1]), opening.lead) || heading.closest('.marxy-part') !== null) return;
  if (markLead(heading, opening, true)) heading.style.setProperty(ID_CHARS, String(opening.lead.id.length));
}

/** Marks what is under `root`: blocks about to go on a report's page, or the page itself when it turns out to be one. */
export function markFindings(root: ParentNode & Node): void {
  for (const list of root.querySelectorAll<HTMLElement>('ul')) markList(list);
  for (const heading of root.querySelectorAll<HTMLElement>('h2, h3, h4')) markHeading(heading);
  const doc = root.ownerDocument;
  if (doc === null) return;
  const names: Text[] = [];
  for (const table of root.querySelectorAll(TABLES)) {
    const walker = doc.createTreeWalker(table, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) =>
      node.nodeType === Node.TEXT_NODE
        ? MAY_BREAK.test((node as Text).data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
        : (node as Element).matches(OWN_LINES) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP,
    );
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) names.push(node as Text);
  }
  for (const node of names) markNames(node);
}

/** Takes every mark out again: the page of another kind, element for element. */
export function unmarkFindings(root: ParentNode): void {
  const split = new Set<Element>();
  // Only a break put between two pieces: one with text before it is another's (long-runs.ts).
  for (const wbr of root.querySelectorAll(`.${NAME_CLASS} + wbr`)) if (wbr.previousSibling === wbr.previousElementSibling) wbr.remove();
  for (const span of root.querySelectorAll(`.${NAME_CLASS}, ${PARTS}`)) {
    if (span.parentElement) split.add(span.parentElement);
    while (span.firstChild) span.before(span.firstChild);
    span.remove();
  }
  for (const el of split) el.normalize();
  for (const el of root.querySelectorAll<HTMLElement>(`.${LIST_CLASS}, .${FINDING_CLASS}`)) {
    el.classList.remove(LIST_CLASS, FINDING_CLASS);
    el.style.removeProperty(ID_CHARS);
    for (const name of ['class', 'style']) if (el.getAttribute(name) === '') el.removeAttribute(name);
  }
}
