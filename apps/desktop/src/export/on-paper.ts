// What the page on the screen has to change for a sheet of paper: a sheet does not scroll, so what scrolls in the window
// is made to fit the sheet's width, and paragraphs set for the window's width are wrapped by the browser at the paper's.
// All of it is rules for print media and one mark on each box that needs its own: the page in the window is neither moved
// nor set again, and is as it was when the rules go.
import { FOR_PAPER, ON_SCREEN } from '../view/paper-rows.ts';
import { widestRows } from './widest-rows.ts';

/** One px less than the sheet between its margins, so a fraction lost in rounding never puts an edge past it. */
export const sheetWidth = (paper: 'A4' | 'Letter', marginMm: number): number => Math.floor((((paper === 'Letter' ? 215.9 : 210) - 2 * marginMm) * 96) / 25.4) - 1;

// Each size and each width has one rule however many boxes wear it, found by its attribute: a rule per table and column,
// tried on every element of the page, took most of the time of printing a long page of tables.
/** The mark on a table or formula that is made smaller: `f` or, where it also breaks words, `b`, and its size in thousandths. */
const MARK = 'data-marxy-paper';
/** On the cells of a table's widest row, where it breaks words: the least width of the column, in px. */
const COLUMN = 'data-marxy-paper-col';
/** On the hidden copy that boxes are measured in. */
const MEASURE = 'data-marxy-paper-measure';

/**
 * Words and figures are kept whole while the type is at least this much of its size (a table's 15 px is then 4.7 pt, a dense
 * table's in print): a figure broken in two is misread. A table wider than that has its widest columns broken inside words
 * instead, and is set larger.
 */
const WHOLE = 0.42;
const BROKEN = 0.5;
/** A column this wide, in px before it is made smaller, has room for a few letters and its padding. */
const FEW = 48;
/** A cell's side padding in a table made smaller, in em. */
const CELL_PAD = 0.5;
/** Added to a column's least width, in px: a word a fraction wider than its column is broken. */
const SLACK = 3;
/** The article's side gutter on a sheet, in px (base.css: 24 px where the box is 30 em wide or more). */
const GUTTER = 24;

/** The rules that hold under `scope`, on paper and in the copy measured for it. */
const wrapping = (scope: string): string => `
${scope} [${ON_SCREEN}] { display: none !important; }
${scope} [${FOR_PAPER}] { display: block !important; contain: none; }
${scope} [${FOR_PAPER}] > .marxy-lines-row { contain: none; }
${scope} [${FOR_PAPER}] > .marxy-lines-row > .marxy-lines-no { position: static; float: inline-start; margin-inline-start: calc(var(--marxy-lines-digits, 6) * -1ch - 2ch); }
${scope} tbody[${FOR_PAPER}] { display: table-row-group !important; }
${scope} .marxy-reading-table th { min-width: 0 !important; }
${scope} .marxy-set { white-space: normal; }
${scope} .marxy-lb { display: none; }
${scope} .marxy-hang { display: inline; margin-inline-start: 0 !important; line-height: inherit; }
${scope} :is(table, .marxy-reading-scroll, .marxy-nb-html, .marxy-diagram-scroll, .katex-display) { max-width: 100%; overflow: visible; mask-image: none; }
${scope} table::after, ${scope} .marxy-reading-foot[data-marxy-more-cols]::after { content: none !important; }
${scope} pre { max-width: 100%; }
${scope} .marxy-diagram-scroll > svg { min-width: 0; }
${scope} [${MARK}] :is(td, th) { box-sizing: border-box; padding-inline: 0 ${CELL_PAD}em; white-space: normal; }
${scope} [${MARK}^="b"] :is(td, th) { overflow-wrap: anywhere; }
${scope} [${MARK}^="b"] :is(.marxy-name, code) { white-space: normal; }
${scope} .katex-display[${MARK}^="b"] > .katex { white-space: normal; }`;

/** The rules that every print of a pane wears; `scope` is the pane's selector. */
export const paperRules = (scope: string): string => `@media print {${wrapping(scope)}\n}`;

/**
 * The most a column may keep as its own least width so that all of them come to `total`: the narrow ones keep theirs, and
 * the widest give up what is missing.
 */
export function columnCap(widths: readonly number[], total: number): number {
  let left = total;
  const sorted = [...widths].sort((a, b) => a - b); // scale: the columns of one table
  for (let i = 0; i < sorted.length; i++) {
    const share = left / (sorted.length - i);
    if (sorted[i]! > share) return share;
    left -= sorted[i]!;
  }
  return Infinity;
}

/**
 * `columnCap`, with some of the room left for the columns that read best with more than their least (a sentence beside a
 * long address), as long as no other column has to break for it.
 */
function capFor(columns: readonly number[], total: number): number {
  const all = columnCap(columns, total);
  const less = columnCap(columns, total * 0.65);
  return columns.every((w) => w <= less || w > all) ? less : all;
}

const widestRow = (table: Element): HTMLTableRowElement | null => {
  let best: HTMLTableRowElement | null = null;
  let seen = 0;
  for (const row of table.querySelectorAll('tr')) {
    if (!best || row.cells.length > best.cells.length) best = row;
    if (++seen >= 4) break;
  }
  return best;
};

/** What the boxes between `el` and `article` take from its width: their side margins, borders and padding. */
function indentOf(el: Element, article: Element, known: Map<Element, number>): number {
  const up = el.parentElement;
  if (!up || up === article || !article.contains(up)) return 0;
  const had = known.get(up);
  if (had !== undefined) return had;
  const cs = getComputedStyle(up);
  let own = 0;
  for (const side of ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth', 'marginLeft', 'marginRight'] as const) own += Math.max(0, parseFloat(cs[side]) || 0);
  // How far a list is set in depends on the margin beside the column, which a sheet hardly has (base.css): at most this.
  if (up.matches('ul, ol')) own = Math.max(own, 2.25 * parseFloat(cs.fontSize));
  const all = own + indentOf(up, article, known);
  known.set(up, all);
  return all;
}

interface Wide {
  readonly el: HTMLElement;
  /** What the sheet has for it, in px. */
  readonly room: number;
  /** It is wider than its room as it stands in the window, or may be: a table with only some rows there does not say. */
  readonly over: boolean;
  /** The least width of each of a table's columns with its words whole; none for a formula. */
  columns: number[];
  /** Its least width, with its words whole or, when `breaks`, not. */
  need: number;
  breaks: boolean;
}

// scale: the cells of one row (the columns), reads only
const widths = (row: HTMLTableRowElement | null): number[] => (row ? [...row.cells].map((cell) => cell.getBoundingClientRect().width) : []);
const sum = (all: readonly number[]): number => all.reduce((total, w) => total + w, 0);

/**
 * The least widths of a table's columns with the paper's padding, read from the page itself: a table that scrolls in the
 * window has each column at its least there. Null when it does not scroll, or keeps lines whole that paper would wrap.
 */
function columnsNow(table: HTMLElement): number[] | null {
  if (table.matches('.marxy-reading-table') || table.scrollWidth <= table.clientWidth + 1 || table.querySelector('.marxy-set')) return null;
  const row = widestRow(table);
  const all = widths(row);
  if (all.length < 2) return null;
  // The last cell has no padding, so it is taken for one that lost none.
  const cs = getComputedStyle(row!.cells[0]!);
  const less = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) - parseFloat(cs.fontSize) * CELL_PAD;
  return all.map((w, i) => (i < all.length - 1 ? w - less : w + parseFloat(cs.fontSize) * CELL_PAD));
}

/** `el` again, to be measured: a data file's table with the few rows that give its columns their width. */
function copyOf(el: HTMLElement): HTMLElement {
  if (!el.matches('.marxy-reading-table')) return el.cloneNode(true) as HTMLElement;
  const copy = el.cloneNode(false) as HTMLElement;
  for (const part of el.children) {
    if (part.hasAttribute(ON_SCREEN)) continue;
    const rows = part.localName === 'tbody' ? widestRows(part as HTMLTableSectionElement) : null;
    const again = part.cloneNode(rows === null) as Element;
    if (rows) for (const row of rows) again.append(row.cloneNode(true));
    copy.append(again);
  }
  return copy;
}

/** `boxes` laid out for paper in a hidden copy of the article, out of the page's flow, and given to `read` to measure. */
function inCopy(article: HTMLElement, boxes: readonly Wide[], read: (copies: readonly HTMLElement[]) => void): void {
  const copy = article.cloneNode(false) as HTMLElement;
  copy.removeAttribute('id');
  copy.setAttribute(MEASURE, '');
  copy.inert = true;
  const fonts = boxes.map(({ el }) => getComputedStyle(el).fontSize); // scale: style reads only, before anything is written
  const copies = boxes.map(({ el, breaks, columns }, n) => {
    const c = copyOf(el);
    c.classList.remove('marxy-fold-out', 'marxy-focus-out');
    c.setAttribute(MARK, breaks ? 'b' : 'f');
    // A formula wears the size of the block it is in.
    if (!el.matches('table')) c.style.fontSize = fonts[n]!;
    // scale: the cells of one row (the columns)
    else if (breaks) columns.forEach((w, i) => widestRow(c)!.cells[i]!.style.setProperty('min-width', `${w}px`, 'important'));
    return c;
  });
  for (const c of copies) copy.append(c);
  const at = `[${MEASURE}]`;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`${at}${at}${at} { position: fixed !important; visibility: hidden; contain: strict; width: 10px; height: 10px; overflow: hidden; pointer-events: none; }
${wrapping(at)}
${at} > [${MARK}][${MARK}] { width: min-content; max-width: none; margin: 0; }`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  // A page made for the paper alone stands in a box the window does not show, where nothing has a width.
  (article.closest(`[${FOR_PAPER}]`) ?? article).after(copy);
  read(copies);
  copy.remove();
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
}

/** The tables and formulas of `article` a sheet `width` px wide may cut, from one read of the page as it stands. */
function wideBoxes(article: HTMLElement, width: number, skip: (el: Element) => boolean): Wide[] {
  const boxes = [...article.querySelectorAll<HTMLElement>('table, .katex-display')];
  if (boxes.length === 0) return [];
  const own = getComputedStyle(article);
  const gutters = Math.max(GUTTER, parseFloat(own.paddingLeft) || 0) + Math.max(GUTTER, parseFloat(own.paddingRight) || 0);
  const whole = Math.min(width - gutters, parseFloat(own.maxWidth) || Infinity);
  const known = new Map<Element, number>();
  const partly = new Set<Element | null>([...article.querySelectorAll(`tbody[${FOR_PAPER}]`)].map((rows) => rows.parentElement));
  const wide: Wide[] = [];
  for (const el of boxes) {
    // scale: reads only, one layout. A box with no width is folded away: it is measured in case it is printed open.
    const now = Math.max(el.offsetWidth, el.scrollWidth);
    const room = Math.max(1, whole - indentOf(el, article, known));
    const over = now > room || partly.has(el);
    if ((now !== 0 && !over) || skip(el) || el.parentElement!.closest('table')) continue;
    wide.push({ el, room, over, columns: el.matches('table') ? (columnsNow(el) ?? []) : [], need: 0, breaks: false });
  }
  return wide;
}

export interface Fitted {
  /** The rules that make the marked boxes smaller, for print media. */
  readonly rules: readonly string[];
  /** Takes the marks off the page. */
  unmark(): void;
}

/**
 * Finds the tables and formulas of `article` that a sheet `width` px wide would cut, and says how much smaller each must be
 * to be on it whole. Words stay whole down to WHOLE of the size; a table wider than that also breaks words, in its widest
 * columns first, and a formula breaks at its operators. Most pages have no such box and cost one read. What the page itself
 * does not tell is measured in a hidden copy, all in one layout (two when a formula breaks or a table has very many
 * columns), so nothing on the page moves.
 */
export function fitToSheet(article: HTMLElement, scope: string, width: number, skip: (el: Element) => boolean): Fitted {
  const wide = article.hidden ? [] : wideBoxes(article, width, skip);
  if (wide.length === 0) return { rules: [], unmark: () => {} };
  const unknown = wide.filter((w) => w.columns.length === 0);
  if (unknown.length > 0)
    inCopy(article, unknown, (copies) => {
      unknown.forEach((w, i) => {
        w.need = Math.max(copies[i]!.offsetWidth, copies[i]!.scrollWidth);
        if (w.room / w.need < WHOLE && w.el.matches('table')) w.columns = widths(widestRow(copies[i]!));
      });
    });
  const again: Wide[] = [];
  for (const w of wide) {
    w.need ||= sum(w.columns);
    if (w.room / w.need >= WHOLE) continue;
    w.breaks = true;
    const cap = capFor(w.columns, w.room / BROKEN - 1 - SLACK * w.columns.length);
    w.columns = w.columns.map((c) => Math.floor(Math.min(c, cap)) + SLACK);
    // With room for a few letters in every column the columns' widths are the table's.
    if (w.columns.length > 0 && cap >= FEW) w.need = sum(w.columns);
    else again.push(w);
  }
  if (again.length > 0)
    inCopy(article, again, (copies) => {
      again.forEach((w, i) => (w.need = Math.max(copies[i]!.offsetWidth, copies[i]!.scrollWidth)));
    });

  const rules = new Set<string>();
  const marked: HTMLElement[] = [];
  const mark = (el: HTMLElement, name: string, value: string, style: string): void => {
    el.setAttribute(name, value);
    marked.push(el);
    rules.add(`${scope} [${name}="${value}"] { ${style} }`);
  };
  for (const { el, room, over, need, breaks, columns } of wide) {
    const size = Math.floor(1000 * Math.min(breaks ? BROKEN : 1, room / (need + 1)));
    // One wider than its room now that fits with its cells wrapped is marked at its full size: until it is marked, the
    // cells of a data file's table stay on one line.
    if (size >= 1000 && !over) continue;
    mark(el, MARK, `${breaks ? 'b' : 'f'}${size}`, `zoom: ${size / 1000};`);
    // scale: the cells of one row (the columns)
    if (breaks) columns.forEach((w, i) => mark(widestRow(el)!.cells[i]!, COLUMN, String(w), `min-width: ${w}px !important;`));
  }
  return {
    rules: rules.size > 0 ? [`@media print {\n${[...rules].join('\n')}\n}`] : [],
    unmark: () => {
      for (const el of marked) {
        el.removeAttribute(MARK);
        el.removeAttribute(COLUMN);
      }
    },
  };
}
