// The table lens's shared state and the small questions asked of it. One `Core` holds what the factory's closure held
// as `let`s; the sibling modules read and write it and call each other through `core.fn`, so a call crosses the
// module boundary at the moment it is made, as the nested functions did.
import { recordCount, RECORD_ROW, type TableScan } from '@marxy/core/src/data/delimited.ts';
import { columnType, type ColumnProfile, type ColumnStats, type ColumnType } from '@marxy/core/src/data/table-view.ts';
import type { DocumentStore } from '../../document/store.ts';
import type { AppPane } from '../../pane/index.ts';
import type { Pane } from '../../pane/pane-set.ts';
import { yieldToMain } from '../../scheduler/index.ts';
import type { LensState, TableLens } from '../table-lens.ts';

/** The mount's attribute while a lens covers its Source (scripts/registry.json). */
export const LENS_ATTRIBUTE = 'data-marxy-lens';
/** Records read and drawn before the first yield: more than a screen. */
export const FIRST_RECORDS = 120;
/** A slice of reading, sorting or counting holds the main thread about this long. */
export const SLICE_MS = 8;
/** Rows drawn above and below the screen. */
export const OVERSCAN = 12;
/** Pixels of columns drawn to the left and right of the screen. */
export const COL_MARGIN = 320;
/** The scroll height is never more than this many pixels; a longer table is scrolled through a scale (WebKit's layout limit is ~33M). */
export const MAX_SCROLL_PX = 16_000_000;
/** Rows read to choose the column widths. */
export const WIDTH_SAMPLE = 200;
/** At most this many places a count lists. */
export const PLACES = 12;

/** Gives the loop back through the scheduler, the one owner of the yield. */
export const yieldNow = (): Promise<void> => yieldToMain();

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The calls that cross modules; each module's `install` fills in its own. */
export interface Fns {
  // draw.ts
  chooseWidths(): void;
  fitWidths(): void;
  headerLabel(c: number): string;
  drawHead(): void;
  drawBody(force?: boolean): void;
  drawFoot(): void;
  drawAll(): void;
  scheduleDraw(): void;
  // info.ts
  drawInfo(): void;
  // work.ts
  account(): void;
  read(): void;
  applySort(): Promise<void>;
  applyStats(): Promise<void>;
  wantStats(): void;
  queue(fn: () => Promise<void>): Promise<void>;
  cycleSort(c: number): Promise<void>;
  // actions.ts
  select(pos: number, col: number, scroll?: boolean): void;
  jumpToSource(start: number, end: number): Promise<void>;
  // the factory
  teardown(): Promise<void>;
}

export interface Core {
  readonly pane: Pane<AppPane>;
  readonly store: DocumentStore;
  readonly mount: HTMLElement;
  readonly file: string;
  readonly csv: boolean;
  readonly kindWord: string;
  readonly root: HTMLElement;
  readonly info: HTMLElement;
  readonly scroller: HTMLElement;
  readonly table: HTMLTableElement;
  readonly colgroup: HTMLElement;
  readonly thead: HTMLElement;
  readonly tbody: HTMLElement;
  readonly tfoot: HTMLElement;
  readonly spacerTop: HTMLTableRowElement;
  readonly spacerBottom: HTMLTableRowElement;
  readonly fieldCounts: Map<number, number>;
  readonly slices: { read: number; widestRead: number; sort: number; stats: number };
  readonly fn: Fns;
  lens: TableLens;

  scan: TableScan;
  generation: number;
  header: boolean;
  /** The reader chose the header with a click: a reload keeps the choice instead of inferring again. */
  headerChosen: boolean | null;
  sort: { col: number; dir: 'asc' | 'desc' } | null;
  order: Int32Array | null;
  statsOn: boolean;
  /** Per column, once counted: the columns in view are counted first and the rest as they scroll in. */
  stats: (ColumnStats | null)[] | null;
  statsQueued: boolean;
  selected: { pos: number; col: number } | null;
  columns: number;
  widths: number[];
  profiles: ColumnProfile[];
  profileRow0: ColumnProfile[];
  decodedFields: number;
  counted: number;
  rowH: number;
  /** The left edge of each data column in the table's own pixels (the row-number column first), and one past the last. */
  colX: Float64Array;
  /** Bumped whenever the widths are fitted again, so the cells in view are laid out again. */
  layout: number;
  /** The `layout` the columns of the table (its colgroup) were last drawn at. */
  headLayout: number;
  /** The columns drawn: `[first, last)`. Everything else is a spacer. */
  win: { first: number; last: number };
  drawn: { first: number; last: number; version: number; cfirst: number; clast: number; layout: number };
  /** The scroll's scale the rows on screen were drawn at; 0 before the first draw. */
  drawnK: number;
  /** The scroll the rows on screen were drawn at. */
  drawnTop: number;
  version: number;
  firstDraw: LensState['firstDraw'];
  busy: string | null;
  closed: boolean;
  reading: Promise<void>;
  work: Promise<void>;
  frame: number;
  fittedTo: number;
}

export const base = (m: Core): number => (m.header && recordCount(m.scan) > 0 && m.scan.records.kind.data[0] === RECORD_ROW ? 1 : 0);
export const viewLength = (m: Core): number => (m.order ? m.order.length : Math.max(0, recordCount(m.scan) - base(m)));
export const recordAt = (m: Core, pos: number): number => (m.order ? m.order[pos]! : base(m) + pos);

export function typeOf(m: Core, c: number): ColumnType {
  const p = m.profiles[c];
  const q = m.header ? undefined : m.profileRow0[c];
  if (!q) return columnType(p);
  return columnType({ numbers: (p?.numbers ?? 0) + q.numbers, idents: (p?.idents ?? 0) + q.idents, empty: (p?.empty ?? 0) + q.empty, other: (p?.other ?? 0) + q.other });
}
export const types = (m: Core): ColumnType[] => Array.from({ length: m.columns }, (_, c) => typeOf(m, c));

/** The columns to draw: those in view and a margin either side (a binary search over the columns' edges). */
export function colWindow(m: Core): { first: number; last: number } {
  const { columns, scroller, colX } = m;
  if (columns === 0) return { first: 0, last: 0 };
  const left = scroller.scrollLeft - COL_MARGIN;
  const right = scroller.scrollLeft + (scroller.clientWidth || 1000) + COL_MARGIN;
  let lo = 0;
  let hi = columns;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (colX[mid + 1]! > left) hi = mid;
    else lo = mid + 1;
  }
  const first = Math.min(lo, columns - 1);
  lo = first + 1;
  hi = columns;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (colX[mid]! >= right) hi = mid;
    else lo = mid + 1;
  }
  return { first, last: lo };
}

/** The table's height as the rows would make it, and the scale of the scroll when it is taller than the scroller can be. */
export const fullHeight = (m: Core): number => viewLength(m) * (m.rowH || 24);
export const scale = (m: Core): number => {
  const full = fullHeight(m);
  const h = m.scroller.clientHeight;
  return full > MAX_SCROLL_PX ? Math.max(1, (full - h) / (MAX_SCROLL_PX - h)) : 1;
};
