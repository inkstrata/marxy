// What the reader does with the grid: moving the selection, copying, the cell menus and the jump back to Source.
import { byteToUtf16 } from '@marxy/core';
import { cellOf, fieldsOf, fieldValue, rawText, RECORD_ROW } from '@marxy/core/src/data/delimited.ts';
import { csvOf, tsvOf } from '@marxy/core/src/operations/copy-table.ts';
import { appHandle } from '../../commands/app-handle.ts';
import { writeCopy } from '../../commands/copy-write.ts';
import { notify } from '../../notices/index.ts';
import { buildAppContext } from '../../selection/bind.ts';
import { closeVerbMenu, openVerbMenu, type MenuAnchor, type VerbMenuRow } from '../../selection/verb-menu.ts';
import type { ContextMenu } from '../../menu/context.ts';
import { recordAt, scale, viewLength, yieldNow, type Core } from './model.ts';

/** What the events and the lens's own verbs need of the selection and the menus. */
export interface Actions {
  openCopyAs(at?: MenuAnchor): void;
  openCellMenu(at?: MenuAnchor): void;
  /** The selected cell's menu, at `at` (under the cell by default); null with no cell selected. */
  cellMenu(at?: MenuAnchor): ContextMenu | null;
  copyValue(): Promise<void>;
}

export function installActions(m: Core): Actions {
  const { fn, scroller, thead, tfoot, tbody, mount, store, pane, file, csv } = m;

  fn.select = (pos: number, col: number, scroll = true): void => {
    const total = viewLength(m);
    if (total === 0) return;
    m.selected = { pos: Math.max(0, Math.min(total - 1, pos)), col: Math.max(0, Math.min(Math.max(0, m.columns - 1), col)) };
    if (scroll) {
      scrollToPos(m.selected.pos);
      scrollToCol(m.selected.col);
    }
    m.version++;
    fn.drawBody(true);
  };

  function scrollToPos(pos: number): void {
    const h = m.rowH || 24;
    const k = scale(m);
    const head = thead.getBoundingClientRect().height;
    const foot = tfoot.hidden ? 0 : tfoot.getBoundingClientRect().height;
    const view = scroller.clientHeight - head - foot;
    const virtualTop = scroller.scrollTop * k;
    const y = pos * h;
    if (y < virtualTop) scroller.scrollTop = y / k;
    else if (y + h > virtualTop + view) scroller.scrollTop = (y + h - view) / k;
  }

  /** Brings column `col` into view, under the row-number column that stays put on the left. */
  function scrollToCol(col: number): void {
    if (col < 0 || col >= m.columns) return;
    const rn = m.colX[0]!;
    const left = m.colX[col]!;
    const right = m.colX[col + 1]!;
    const x = scroller.scrollLeft;
    const room = scroller.clientWidth;
    if (left - rn < x) scroller.scrollLeft = Math.max(0, left - rn);
    else if (right > x + room) scroller.scrollLeft = right - room;
  }

  /** The cell node of the selection: the raw field in bytes, or null for an absent cell or a row that is not one. */
  function selectedCell(): { readonly f: number; readonly r: number } | null {
    const selected = m.selected;
    if (!selected) return null;
    const r = recordAt(m, selected.pos);
    if (m.scan.records.kind.data[r] !== RECORD_ROW) return null;
    const [first, end] = fieldsOf(m.scan, r);
    return first + selected.col < end ? { f: first + selected.col, r } : null;
  }

  async function copyValue(): Promise<void> {
    const cell = selectedCell();
    const ctx = buildAppContext(appHandle());
    if (!cell) {
      notify({ kind: 'refused', text: 'Nothing to copy · this cell is absent: its row has no field here · Copy as copies the row\'s table' });
      return;
    }
    // A single cell copies its decoded value, as the reader reads it, with no formula guard.
    await writeCopy(ctx, { text: cellOf(m.scan, cell.f, file).value }, 'Copied the cell');
  }

  async function copySourceField(): Promise<void> {
    const cell = selectedCell();
    if (!cell) return;
    const node = cellOf(m.scan, cell.f, file);
    // The exact bytes of the raw field, quotes and doubled quotes included.
    await writeCopy(buildAppContext(appHandle()), { text: rawText(m.scan, node.src.start, node.src.end) }, 'Copied the source field (CSV)');
  }

  /** The grid as shown (header, then rows in the view's order), each cell's decoded value; an unreadable row is its raw line. */
  async function gridAsShown(): Promise<string[][]> {
    await m.reading;
    const grid: string[][] = [];
    if (m.header) grid.push(Array.from({ length: m.columns }, (_, c) => fn.headerLabel(c)));
    const total = viewLength(m);
    for (let pos = 0; pos < total; pos++) {
      const r = recordAt(m, pos);
      if (m.scan.records.kind.data[r] !== RECORD_ROW) {
        grid.push([rawText(m.scan, m.scan.records.start.data[r]!, m.scan.records.end.data[r]!)]);
      } else {
        const [first, end] = fieldsOf(m.scan, r);
        const row: string[] = [];
        for (let c = 0; c < Math.max(m.columns, end - first); c++) row.push(first + c < end ? fieldValue(m.scan, first + c) : '');
        grid.push(row);
      }
      if ((pos & 8191) === 8191) await yieldNow();
    }
    return grid;
  }

  async function copyTable(format: 'tsv' | 'csv'): Promise<void> {
    const grid = await gridAsShown();
    // Many cells the reader has not each seen: every one that a spreadsheet would run is guarded (03-selection-and-operations.md).
    const text = format === 'tsv' ? tsvOf(grid) : csvOf(grid);
    await writeCopy(buildAppContext(appHandle()), { text }, `Copied the table as ${format.toUpperCase()}`);
  }

  function anchorOfSelection(): MenuAnchor {
    const selected = m.selected;
    const td = selected ? tbody.querySelector<HTMLElement>(`#marxy-table-lens-${m.generation}-${selected.pos}-${selected.col}`) : null;
    const box = (td ?? scroller).getBoundingClientRect();
    return td ? { x: Math.round(box.left), y: Math.round(box.bottom), top: Math.round(box.top) } : { x: Math.round(box.left + 40), y: Math.round(box.top + 60) };
  }

  function copyAsRows(): VerbMenuRow[] {
    const rows: VerbMenuRow[] = [];
    if (selectedCell()) rows.push({ command: null, key: 'table.copy-value', title: 'Value (plain text)', run: copyValue });
    if (csv && selectedCell()) rows.push({ command: null, key: 'table.copy-source-field', title: 'Source field (CSV)', run: copySourceField });
    rows.push({ command: null, key: 'table.copy-tsv', title: 'Table as TSV', run: () => copyTable('tsv') });
    rows.push({ command: null, key: 'table.copy-csv', title: 'Table as CSV', run: () => copyTable('csv') });
    return rows;
  }

  function openCopyAs(at: MenuAnchor = anchorOfSelection()): void {
    openVerbMenu(at, buildAppContext(appHandle()), { registered: [], rows: copyAsRows(), label: 'Copy as' });
  }

  /** Sort by…: the column's two orders and the file's, the one shown now left out. The view only; the file is unchanged. */
  function openSortBy(col: number, at: MenuAnchor): void {
    const now = m.sort?.col === col ? m.sort.dir : null;
    const rows: VerbMenuRow[] = [];
    if (now !== 'asc') rows.push({ command: null, key: 'table.sort-asc', title: 'Ascending', run: () => m.lens.sortBy(col, 'asc') });
    if (now !== 'desc') rows.push({ command: null, key: 'table.sort-desc', title: 'Descending', run: () => m.lens.sortBy(col, 'desc') });
    if (m.sort !== null) rows.push({ command: null, key: 'table.sort-none', title: 'As in the file', run: () => m.lens.sortBy(col, null) });
    openVerbMenu(at, buildAppContext(appHandle()), { registered: [], rows, label: 'Sort by' });
  }

  /** The `cell` verbs, in the menu's groups. */
  function cellMenu(at: MenuAnchor = anchorOfSelection()): ContextMenu | null {
    if (!m.selected) return null;
    const cell = selectedCell();
    const col = m.selected.col;
    const r = recordAt(m, m.selected.pos);
    const rows: VerbMenuRow[] = [];
    if (cell) rows.push({ command: null, key: 'table.copy', group: 'copy', title: 'Copy', chord: 'Mod+C', run: copyValue });
    rows.push({ command: null, key: 'table.copy-as', group: 'copy', title: 'Copy as…', chord: 'Mod+Shift+C', run: () => openCopyAs(at) });
    if (csv && cell) rows.push({ command: null, key: 'table.copy-source-field', group: 'copy', title: 'Copy source field', run: copySourceField });
    if (cell) {
      const node = cellOf(m.scan, cell.f, file);
      rows.push({ command: null, key: 'table.jump', group: 'find', title: 'Jump to source', run: () => fn.jumpToSource(node.src.start, node.src.end) });
    } else {
      rows.push({ command: null, key: 'table.jump', group: 'find', title: 'Jump to source', run: () => fn.jumpToSource(m.scan.records.start.data[r]!, m.scan.records.end.data[r]!) });
    }
    rows.push({ command: null, key: 'table.open-source', group: 'elsewhere', title: 'Open in Source', run: () => m.lens.close() });
    rows.push({ command: null, key: 'table.column-stats', group: 'view', title: m.statsOn ? 'Hide column stats' : 'Column stats', run: () => m.lens.setStats() });
    rows.push({ command: null, key: 'table.sort', group: 'view', title: 'Sort by…', run: () => openSortBy(col, at) });
    return { label: 'Cell', rows, at, context: buildAppContext(appHandle()) };
  }

  function openCellMenu(at?: MenuAnchor): void {
    const menu = cellMenu(at);
    if (menu) openVerbMenu(menu.at!, menu.context!, { registered: [], rows: menu.rows, label: menu.label });
  }

  /** Leaves the grid and selects bytes `[start, end)` in Source: a cell lands on its whole raw field. */
  fn.jumpToSource = async (start: number, end: number): Promise<void> => {
    closeVerbMenu();
    await fn.teardown();
    await pane.view.jumpToSource(start);
    const { activeSourceEditor } = await import('../../source/editor.ts');
    const { utf16ToCmPos } = await import('../../source/cm-position.ts');
    const editor = activeSourceEditor(mount);
    const buffer = store.snapshot().buffer;
    if (!editor) return;
    const state = editor.view.state;
    const from = utf16ToCmPos(buffer, state, byteToUtf16(buffer, start));
    const to = utf16ToCmPos(buffer, state, byteToUtf16(buffer, end));
    editor.view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
    editor.view.focus();
  };

  return { openCopyAs, openCellMenu, cellMenu, copyValue };
}
