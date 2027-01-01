// The table lens: a `.csv` or `.tsv` shown as a grid in place of its Source, in the
// pane's own Source mount, until Esc or the Table tool again returns to Source at the same row.
//
// What it promises:
// - **It never writes** (commitment 3). The grid is derived from the store's bytes by core's `delimited-table` deriver;
//   the header choice, the sort and the column stats are view state; no cell reaches a splice. Source keeps the file
//   byte for byte. A `cell` selection is the whole raw field in bytes; ⌘C copies its decoded value; *Source field (CSV)*
//   copies the raw field; a copy of the whole table guards a formula.
// - **Nothing hidden silently** (commitment 4). One line over the grid says what it is and what it reshaped (header,
//   decoded fields, unreadable rows, short rows, blank lines, a BOM), each count a list of its places; a decoded cell is
//   marked at rest and its raw field is its description; a line break, a bidi control, a zero-width character and a byte
//   that is not UTF-8 are each shown as a mark; an absent cell is told from an empty one.
// - **First rows never wait for the whole file** (commitment 5). The first screen of records is read and drawn at once;
//   the rest is read a few milliseconds a slice with the loop given back between slices, and a sort or the stats of a
//   column are worked the same way (core's `data/table-view.ts`). The grid draws only the rows and the columns on screen
// a file of thousands of columns costs the cells in view, not the cells in the file, and the stats are counted
//   for the columns in view and for others as they scroll in.
import { createScan, delimiterFor, recordCount, type TableScan } from '@marxy/core/src/data/delimited.ts';
import type { ColumnStats, ColumnType } from '@marxy/core/src/data/table-view.ts';
import type { DocumentStore } from '../document/store.ts';
import type { ContextMenus } from '../menu/context.ts';
import type { AppPane } from '../pane/index.ts';
import type { Pane } from '../pane/pane-set.ts';
import { closeVerbMenu } from '../selection/verb-menu.ts';
import type { KeptRows } from '../view/every-row.ts';
import { installActions } from './table-lens/actions.ts';
import { installDraw } from './table-lens/draw.ts';
import { installEvents } from './table-lens/events.ts';
import { everyRowOf } from './table-lens/every.ts';
import { installInfo } from './table-lens/info.ts';
import { el, LENS_ATTRIBUTE, recordAt, scale, types, viewLength, type Core, type Fns } from './table-lens/model.ts';
import { installWork } from './table-lens/work.ts';

/** What a test, the commands and the strip may ask of an open lens. */
export interface TableLens extends KeptRows {
  readonly pane: Pane<AppPane>;
  /** Back to Source at the selected row (else the first row on screen), the lens gone. */
  close(opts?: { readonly toSource?: boolean }): Promise<void>;
  /** The stats footer on or off (`on` omitted: the other way). */
  setStats(on?: boolean): Promise<void>;
  /** Orders the view by column `col` (`dir` null: the file's order). Writes nothing. */
  sortBy(col: number, dir: 'asc' | 'desc' | null): Promise<void>;
  /** Row 1 a header or a data row. */
  setHeader(on: boolean): void;
  /** Resolves when the file is wholly read and any sort and stats asked for are done. */
  settled(): Promise<void>;
  /** For tests and the menus: what the lens holds now. */
  state(): LensState;
}

export interface LensState {
  readonly done: boolean;
  readonly records: number;
  readonly header: boolean;
  readonly columns: number;
  readonly types: readonly ColumnType[];
  readonly sort: { readonly col: number; readonly dir: 'asc' | 'desc' } | null;
  readonly stats: readonly (ColumnStats | null)[] | null;
  readonly selected: { readonly pos: number; readonly col: number; readonly record: number } | null;
  /** The record index of each view position, header excluded, while the file is read in its own order. */
  readonly order: readonly number[];
  /** Bytes read when the first rows were drawn, and the file's length (commitment 5's record). */
  readonly firstDraw: { readonly bytesRead: number; readonly bytes: number; readonly records: number } | null;
  /** How the slow work was cut: slices of reading (and the most bytes one read), of the last sort and of the last stats. */
  readonly slices: { readonly read: number; readonly widestRead: number; readonly sort: number; readonly stats: number };
}

const lenses = new WeakMap<HTMLElement, TableLens>();

/** The lens over `pane`'s Source, when one is up. */
export function lensOf(pane: Pane<AppPane> | undefined | null): TableLens | null {
  return pane ? (lenses.get(pane.parts.source) ?? null) : null;
}

/** Whether `path` is one the lens reads: a `.csv` or a `.tsv`. */
export const tableReadable = (path: string | null | undefined): boolean => path != null && delimiterFor(path) !== null;


/**
 * Covers `pane`'s Source with the grid (Source first if the pane is in Read; the reader's Source edits are folded into
 * the store first, as leaving Source does, so the grid reads what Source shows). Resolves the lens, or null when the pane
 * holds no CSV or TSV.
 */
export async function openTableLens(pane: Pane<AppPane>, menus: ContextMenus | null): Promise<TableLens | null> {
  const existing = lensOf(pane);
  if (existing) return existing;
  const view = pane.view;
  const path = pane.path();
  if (!tableReadable(path) || view.store() === null) return null;
  if (view.mode !== 'source') await view.setMode('source');
  if (view.mode !== 'source') return null;
  if (view.sourceHasUnfoldedEdits()) await view.foldSource();
  const store = view.store();
  if (store === null || lensOf(pane)) return lensOf(pane);
  return createLens(pane, store, menus);
}


function createLens(pane: Pane<AppPane>, store: DocumentStore, menus: ContextMenus | null): TableLens {
  const mount = pane.parts.source;
  const file = store.snapshot().path;
  const csv = delimiterFor(file) === ',';

  // ---- the DOM -------------------------------------------------------------------------------------------------------
  const root = el('div', 'marxy-table-lens');
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', `Table of ${file.split('/').pop()}`);
  const info = el('p', 'marxy-table-lens-info');
  info.setAttribute('aria-live', 'polite');
  const scroller = el('div', 'marxy-table-lens-scroll');
  const table = el('table', 'marxy-table-lens-grid');
  table.setAttribute('role', 'grid');
  // The grid holds focus and names its selected cell (`aria-activedescendant`); the arrows move the selection.
  table.tabIndex = 0;
  table.setAttribute('aria-readonly', 'true');
  const colgroup = el('colgroup');
  const thead = el('thead');
  const tbody = el('tbody');
  const tfoot = el('tfoot');
  tfoot.hidden = true;
  table.append(colgroup, thead, tbody, tfoot);
  scroller.append(table);
  root.append(info, scroller);
  const spacerTop = el('tr', 'marxy-table-lens-spacer');
  const spacerBottom = el('tr', 'marxy-table-lens-spacer');
  spacerTop.setAttribute('aria-hidden', 'true');
  spacerBottom.setAttribute('aria-hidden', 'true');

  // ---- state ---------------------------------------------------------------------------------------------------------
  const scanOf = (bytes: Uint8Array): TableScan => createScan(bytes, csv ? ',' : '\t');
  const m: Core = {
    pane,
    store,
    mount,
    file,
    csv,
    kindWord: csv ? 'CSV' : 'TSV',
    root,
    info,
    scroller,
    table,
    colgroup,
    thead,
    tbody,
    tfoot,
    spacerTop,
    spacerBottom,
    fieldCounts: new Map<number, number>(),
    slices: { read: 0, widestRead: 0, sort: 0, stats: 0 },
    fn: {} as Fns,
    lens: undefined as unknown as TableLens,
    scan: scanOf(store.snapshot().buffer.bytes),
    generation: 0,
    header: false,
    headerChosen: null,
    sort: null,
    order: null,
    statsOn: false,
    stats: null,
    statsQueued: false,
    selected: null,
    columns: 0,
    widths: [],
    profiles: [],
    profileRow0: [],
    decodedFields: 0,
    counted: 0,
    rowH: 0,
    colX: new Float64Array(1),
    layout: 0,
    headLayout: -1,
    win: { first: 0, last: 0 },
    drawn: { first: -1, last: -1, version: -1, cfirst: -1, clast: -1, layout: -1 },
    drawnK: 0,
    drawnTop: 0,
    version: 0,
    firstDraw: null,
    busy: null,
    closed: false,
    reading: Promise.resolve(),
    work: Promise.resolve(),
    frame: 0,
    fittedTo: -1,
  };
  const { fn } = m;
  installDraw(m);
  installInfo(m);
  installWork(m);
  const actions = installActions(m);
  const { resize, offMenu } = installEvents(m, actions, menus);

  // A mode switch hides the mount; another document empties it: either way the lens is gone.
  const watch = new MutationObserver(() => {
    if (mount.hidden || !root.isConnected) void fn.teardown();
  });
  watch.observe(mount, { attributes: true, attributeFilter: ['hidden'], childList: true });
  // An external change reloads the store: the grid is derived again, and the sort and the stats follow it.
  const unsubscribe = store.subscribe((snap) => {
    if (m.closed || snap.buffer.bytes === m.scan.bytes) return;
    const top = scroller.scrollTop;
    m.scan = scanOf(snap.buffer.bytes);
    m.columns = 0;
    m.profiles = [];
    m.profileRow0 = [];
    m.counted = 0;
    m.decodedFields = 0;
    m.fieldCounts.clear();
    m.order = null;
    m.selected = null;
    m.stats = null;
    fn.read();
    scroller.scrollTop = top;
    if (m.sort) void fn.queue(fn.applySort);
    if (m.statsOn) fn.wantStats();
  });

  fn.teardown = async (): Promise<void> => {
    if (m.closed) return;
    m.closed = true;
    m.generation++;
    if (m.frame) cancelAnimationFrame(m.frame);
    watch.disconnect();
    resize.disconnect();
    offMenu();
    unsubscribe();
    lenses.delete(mount);
    root.remove();
    mount.removeAttribute(LENS_ATTRIBUTE);
    mount.querySelector<HTMLElement>('.marxy-source-frame')?.removeAttribute('inert');
  };

  const lens: TableLens = {
    pane,
    every: () => everyRowOf(m),
    still: () => lens.settled(),
    async close(opts = {}) {
      if (m.closed) return;
      // The row the reader is on: the selected one, else the first on screen. Its first byte is a file offset.
      const pos = m.selected?.pos ?? Math.floor((scroller.scrollTop * scale(m)) / (m.rowH || 24));
      const r = viewLength(m) > 0 ? recordAt(m, Math.max(0, Math.min(viewLength(m) - 1, pos))) : -1;
      const byte = r >= 0 ? m.scan.records.start.data[r]! : 0;
      closeVerbMenu();
      await fn.teardown();
      if (opts.toSource === false) return;
      await pane.view.jumpToSource(byte);
      const { activeSourceEditor } = await import('../source/editor.ts');
      activeSourceEditor(mount)?.view.focus();
    },
    setStats(on) {
      m.statsOn = on ?? !m.statsOn;
      m.statsQueued = true;
      return fn.queue(fn.applyStats);
    },
    sortBy(col, dir) {
      m.sort = dir === null ? null : { col, dir };
      fn.drawInfo();
      return fn.queue(fn.applySort);
    },
    setHeader(on) {
      m.headerChosen = on;
      m.header = on;
      m.selected = null;
      m.version++;
      fn.drawHead();
      fn.drawBody(true);
      fn.drawInfo();
      if (m.sort) void fn.queue(fn.applySort);
      m.stats = null;
      if (m.statsOn) fn.wantStats();
    },
    async settled() {
      for (;;) {
        const r = m.reading;
        const w = m.work;
        await r;
        await w;
        if (r === m.reading && w === m.work) return;
      }
    },
    state() {
      const total = viewLength(m);
      return {
        done: m.scan.done,
        records: recordCount(m.scan),
        header: m.header,
        columns: m.columns,
        types: types(m),
        sort: m.sort ? { ...m.sort } : null,
        stats: m.stats ? [...m.stats] : null,
        selected: m.selected ? { ...m.selected, record: recordAt(m, m.selected.pos) } : null,
        order: Array.from({ length: Math.min(total, 10_000) }, (_, i) => recordAt(m, i)),
        firstDraw: m.firstDraw,
        slices: { ...m.slices },
      };
    },
  };
  m.lens = lens;

  lenses.set(mount, lens);
  mount.setAttribute(LENS_ATTRIBUTE, 'table');
  // The editor stays mounted and keeps its place under the grid, but takes no focus or key while covered.
  mount.querySelector<HTMLElement>('.marxy-source-frame')?.setAttribute('inert', '');
  mount.append(root);
  fn.read();
  table.focus({ preventScroll: true });
  return lens;
}
