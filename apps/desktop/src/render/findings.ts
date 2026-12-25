// What the page of a report gets that no other kind does, put in as its blocks go on the page. In the cells of its tables
// an id, a date and a name in code stay whole, and a path breaks after a slash and nowhere else: a cell is narrow, and the
// engine breaks at every hyphen, so `MT-02` stood on two lines and `src-tauri` read as two names. A paragraph is the
// typesetter's, which has its own rule. Spans and `<wbr>`s only: no character is added or taken away, so `textContent`, a
// copy, find and every byte offset are what they were. Marking a page twice marks it once.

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

/** Marks what is under `root`: blocks about to go on a report's page, or the page itself when it turns out to be one. */
export function markFindings(root: ParentNode & Node): void {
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
  const cells = new Set<Element>();
  for (const wbr of root.querySelectorAll(`.${NAME_CLASS} + wbr`)) wbr.remove();
  for (const name of root.querySelectorAll(`.${NAME_CLASS}`)) {
    if (name.parentElement) cells.add(name.parentElement);
    while (name.firstChild) name.before(name.firstChild);
    name.remove();
  }
  for (const cell of cells) cell.normalize();
}
