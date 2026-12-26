// The grid's drawing: column widths, the header, the rows in view, the spacers and the stats foot.
import {
  FIELD_BREAK,
  FIELD_DECODED,
  fieldValue,
  fieldsOf,
  isValidUtf8,
  rawText,
  recordCount,
  RECORD_ROW,
  RECORD_UNREADABLE,
  type TableScan,
} from '@marxy/core/src/data/delimited.ts';
import type { ColumnType } from '@marxy/core/src/data/table-view.ts';
import { invisibleSegments } from '@marxy/core/src/render/index.ts';
import { appendInvisibleSegments } from '../../render/invisibles-dom.ts';
import { plural } from '../../frame/dom.ts';
import { base, colWindow, el, fullHeight, MAX_SCROLL_PX, OVERSCAN, recordAt, scale, typeOf, viewLength, WIDTH_SAMPLE, type Core } from './model.ts';

/** What an unreadable row says of the lines its quote reached into: they are drawn as rows, and may belong to it. */
const swallowedNote = (lines: number, reason: 'unclosed-quote' | 'after-quote'): string =>
  `${reason === 'unclosed-quote' ? 'the quote runs on' : 'the quote closes later'} · the ${lines === 1 ? 'line' : `${lines.toLocaleString('en-US')} lines`} after it may have been part of it, read as ${lines === 1 ? 'a row' : 'rows'} of ${lines === 1 ? 'its' : 'their'} own`;

const typeWords: Readonly<Record<ColumnType, string>> = { number: 'number', ident: 'id', text: 'text', empty: 'empty' };

/** `value` into `parent`: each line break a visible mark, each flagged character a marker, never raw (commitment 4). */
export function appendText(parent: HTMLElement, value: string, replaced = false): void {
  const parts = value.split(/(\r\n|\n|\r)/);
  for (const part of parts) {
    if (part === '\n' || part === '\r\n' || part === '\r') {
      const mark = el('span', 'marxy-table-lens-break', part === '\r\n' ? '↵' : part === '\n' ? '↵' : '␍');
      mark.title = part === '\r\n' ? 'line break (CRLF) in the field' : part === '\n' ? 'line break (LF) in the field' : 'carriage return in the field';
      parent.append(mark);
      continue;
    }
    if (part === '') continue;
    const pieces = replaced ? part.split('�') : [part];
    pieces.forEach((piece, i) => {
      if (i > 0) {
        const bad = el('span', 'marxy-table-lens-replaced', '�');
        bad.title = 'bytes here are not UTF-8; Source shows them';
        parent.append(bad);
      }
      if (piece !== '') appendInvisibleSegments(parent, invisibleSegments(piece, { inCode: true, sourceStart: 1 }));
    });
  }
}

/** An unreadable record, or the pending one: its own bytes, raw, in the code face, and what they are. */
export function unreadCell(scan: TableScan, r: number): HTMLTableCellElement {
  const td = el('td');
  const fault = scan.faults.get(r);
  const label = el(
    'span',
    'marxy-table-lens-label',
    scan.records.kind.data[r] === RECORD_UNREADABLE ? (fault?.reason === 'unclosed-quote' ? 'Unreadable · a quote is never closed' : 'Unreadable · bytes after a closing quote') : 'Unfinished last record',
  );
  const code = el('code');
  appendText(code, rawText(scan, scan.records.start.data[r]!, scan.records.end.data[r]!));
  td.append(label, code);
  // The lines after it that its quote reached into are drawn as rows of their own below, and may have been part of
  // this record (commitment 4): the row says how many, so none of them reads as certain.
  if (fault && fault.swallowed > 0) td.append(el('span', 'marxy-table-lens-swallowed', swallowedNote(fault.swallowed, fault.reason)));
  return td;
}

/**
 * A cell standing for the columns that are not drawn on one side: one cell, of the width they would have had together.
 * The table has the row-number column, the columns in view and at most these two, however many columns the file has.
 */
function hSpacer<K extends 'td' | 'th'>(tag: K): HTMLElementTagNameMap[K] {
  const cell = el(tag, 'marxy-table-lens-hspacer');
  cell.setAttribute('aria-hidden', 'true');
  return cell;
}

export function installDraw(m: Core): void {
  const { fn, scroller, table, colgroup, thead, tbody, tfoot, spacerTop, spacerBottom } = m;

  /** Each column's width in characters, from the first rows' raw fields; the widths are fixed so a scroll never moves them. */
  fn.chooseWidths = (): void => {
    const scan = m.scan;
    const sample = Math.min(recordCount(scan), WIDTH_SAMPLE);
    const longest = new Array<number>(m.columns).fill(3);
    for (let r = 0; r < sample; r++) {
      if (scan.records.kind.data[r] !== RECORD_ROW) continue;
      const [first, end] = fieldsOf(scan, r);
      for (let f = first; f < end; f++) {
        const c = f - first;
        const len = Math.min(48, scan.fields.end.data[f]! - scan.fields.start.data[f]!);
        if (len > longest[c]!) longest[c] = len;
      }
    }
    m.widths = longest.map((n) => Math.max(4, Math.min(40, n)));
    fn.fitWidths();
  };

  /** The widths in pixels, the data columns grown alike to fill the pane when the grid is narrower than it. */
  fn.fitWidths = (): void => {
    const probe = el('span', undefined, '0000000000');
    probe.style.position = 'absolute';
    probe.style.visibility = 'hidden';
    scroller.append(probe);
    const ch = probe.getBoundingClientRect().width / 10 || 8;
    const pad = parseFloat(getComputedStyle(probe).fontSize || '13') * 1.5;
    probe.remove();
    const digits = String(Math.max(1, Math.ceil(m.scan.bytes.length / 8))).length;
    const rn = Math.ceil(Math.min(9, digits) * ch + pad);
    const data = m.widths.map((w) => Math.ceil(w * ch + pad + ch * 1.5));
    const sum = rn + data.reduce((a, b) => a + b, 0);
    const room = scroller.clientWidth;
    m.fittedTo = room;
    const grow = room > sum && sum > rn ? (room - rn) / (sum - rn) : 1;
    let total = rn;
    m.colX = new Float64Array(data.length + 1);
    m.colX[0] = rn;
    data.forEach((w, i) => {
      total += Math.floor(w * grow);
      m.colX[i + 1] = total;
    });
    table.style.width = `${total}px`;
    m.layout++;
  };

  fn.headerLabel = (c: number): string => {
    if (m.header) {
      const [first, end] = fieldsOf(m.scan, 0);
      if (first + c < end) return fieldValue(m.scan, first + c);
    }
    return `Column ${c + 1}`;
  };

  /** The table's columns for the window `w`: the row numbers, a spacer, the columns in view, a spacer. */
  const tableSpan = (w: { first: number; last: number }): number => w.last - w.first + (w.first > 0 ? 1 : 0) + (w.last < m.columns ? 1 : 0);

  function fitColgroup(): void {
    const { win, colX, columns } = m;
    const cols: HTMLElement[] = [];
    const col = (px: number): void => {
      const c = el('col');
      c.style.width = `${px}px`;
      cols.push(c);
    };
    col(colX[0]!);
    if (win.first > 0) col(colX[win.first]! - colX[0]!);
    for (let c = win.first; c < win.last; c++) col(colX[c + 1]! - colX[c]!);
    if (win.last < columns) col(colX[columns]! - colX[win.last]!);
    colgroup.replaceChildren(...cols);
    m.headLayout = m.layout;
  }

  fn.drawHead = (): void => {
    m.win = colWindow(m);
    fitColgroup();
    const { win, sort, columns } = m;
    // The header is drawn again on a sideways scroll, which replaces its buttons: a sort control that had focus gets it back.
    const focusedCol = thead.contains(document.activeElement) ? (document.activeElement as HTMLElement).closest('th')?.dataset.col : undefined;
    const tr = el('tr');
    tr.setAttribute('aria-rowindex', '1');
    const rn = el('th', 'marxy-table-lens-rn', '#');
    rn.scope = 'col';
    rn.setAttribute('aria-colindex', '1');
    tr.append(rn);
    if (win.first > 0) tr.append(hSpacer('th'));
    for (let c = win.first; c < win.last; c++) {
      const th = el('th');
      th.scope = 'col';
      th.dataset.col = String(c);
      th.setAttribute('aria-colindex', String(c + 2));
      if (typeOf(m, c) === 'number') th.classList.add('marxy-table-lens-num');
      th.setAttribute('aria-sort', sort?.col === c ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none');
      const button = el('button', 'marxy-table-lens-sort');
      button.type = 'button';
      const name = el('span', 'marxy-table-lens-name');
      appendText(name, fn.headerLabel(c));
      const arrow = el('span', 'marxy-table-lens-arrow', sort?.col === c ? (sort.dir === 'asc' ? '↑' : '↓') : '↕');
      arrow.setAttribute('aria-hidden', 'true');
      button.append(name, arrow);
      button.title = `Sort by this column · the view only, the file is unchanged`;
      button.addEventListener('click', () => void fn.cycleSort(c));
      const type = el('span', 'marxy-table-lens-type', typeWords[typeOf(m, c)]);
      th.append(button, type);
      tr.append(th);
    }
    if (win.last < columns) tr.append(hSpacer('th'));
    thead.replaceChildren(tr);
    if (focusedCol !== undefined) {
      const again = thead.querySelector<HTMLButtonElement>(`th[data-col="${focusedCol}"] button`);
      // A column scrolled out of the window takes its focus to the grid, not to the page.
      if (again) again.focus({ preventScroll: true });
      else table.focus({ preventScroll: true });
    }
    table.setAttribute('aria-colcount', String(columns + 1));
    fn.drawFoot();
  };

  function cellNode(r: number, c: number, pos: number): HTMLTableCellElement {
    const scan = m.scan;
    const td = el('td');
    td.dataset.col = String(c);
    td.setAttribute('aria-colindex', String(c + 2));
    td.id = `marxy-table-lens-${m.generation}-${pos}-${c}`;
    const [first, end] = fieldsOf(scan, r);
    if (first + c >= end) {
      td.className = 'marxy-table-lens-absent';
      td.setAttribute('aria-label', `absent: this row has ${plural(end - first, 'field')}`);
      td.title = `No field here: this row has ${plural(end - first, 'field')}, the widest ${m.columns}`;
      return td;
    }
    const f = first + c;
    const flags = scan.fields.flags.data[f]!;
    const s = scan.fields.start.data[f]!;
    const e = scan.fields.end.data[f]!;
    const type = typeOf(m, c);
    if (type === 'number') td.classList.add('marxy-table-lens-num');
    else if (type === 'ident') td.classList.add('marxy-table-lens-ident');
    if (flags & FIELD_BREAK) td.classList.add('marxy-table-lens-multiline');
    appendText(td, fieldValue(scan, f), !isValidUtf8(scan.bytes, s, e));
    if (flags & FIELD_DECODED) {
      td.setAttribute('data-marxy-decoded', '');
      const rawField = rawText(scan, s, e);
      td.title = `decoded from ${rawField}`;
      td.setAttribute('aria-description', `decoded from ${rawField}`);
    }
    if (m.selected && m.selected.pos === pos && m.selected.col === c) {
      td.setAttribute('aria-selected', 'true');
      td.classList.add('marxy-table-lens-selected');
    }
    return td;
  }

  function rowNode(pos: number, w: { first: number; last: number }): HTMLTableRowElement {
    const scan = m.scan;
    const r = recordAt(m, pos);
    const tr = el('tr');
    tr.dataset.record = String(r);
    tr.setAttribute('aria-rowindex', String(pos + 2));
    const kind = scan.records.kind.data[r]!;
    const rn = el('th', 'marxy-table-lens-rn', String(r - base(m) + 1));
    rn.scope = 'row';
    tr.append(rn);
    if (kind !== RECORD_ROW) {
      tr.className = kind === RECORD_UNREADABLE ? 'marxy-table-lens-unreadable' : 'marxy-table-lens-pending';
      const td = unreadCell(scan, r);
      td.colSpan = Math.max(1, tableSpan(w));
      tr.append(td);
      return tr;
    }
    if (w.first > 0) tr.append(hSpacer('td'));
    for (let c = w.first; c < w.last; c++) tr.append(cellNode(r, c, pos));
    if (w.last < m.columns) tr.append(hSpacer('td'));
    return tr;
  }

  fn.scheduleDraw = (): void => {
    if (m.frame) return;
    m.frame = requestAnimationFrame(() => {
      m.frame = 0;
      fn.drawBody();
      fn.drawInfo();
    });
  };

  fn.drawBody = (force = false): void => {
    if (m.closed) return;
    const total = viewLength(m);
    const h = m.rowH || 24;
    const k = scale(m);
    m.drawnK = k;
    const top = scroller.scrollTop;
    m.drawnTop = top;
    const virtualTop = top * k;
    const view = scroller.clientHeight || 600;
    const first = Math.max(0, Math.min(total, Math.floor(virtualTop / h) - OVERSCAN));
    const last = Math.min(total, Math.ceil((virtualTop + view) / h) + OVERSCAN);
    // The columns in view moved (a scroll across, a resize, a wider file): the header is drawn again with the cells.
    const w = colWindow(m);
    if (w.first !== m.win.first || w.last !== m.win.last || m.layout !== m.headLayout) {
      fn.drawHead();
      if (m.statsOn) fn.wantStats();
    }
    const drawn = m.drawn;
    if (!force && first === drawn.first && last === drawn.last && m.version === drawn.version && w.first === drawn.cfirst && w.last === drawn.clast && m.layout === drawn.layout) {
      setSpacers(first, last, total, top, virtualTop, h);
      return;
    }
    m.drawn = { first, last, version: m.version, cfirst: w.first, clast: w.last, layout: m.layout };
    const rows: HTMLTableRowElement[] = [];
    for (let pos = first; pos < last; pos++) rows.push(rowNode(pos, w));
    tbody.replaceChildren(spacerTop, ...rows, spacerBottom);
    table.setAttribute('aria-rowcount', String(total + 1));
    if (!m.rowH && rows.length > 0) {
      const measured = rows.find((r) => !r.className)?.getBoundingClientRect().height ?? 0;
      if (measured > 0) {
        m.rowH = measured;
        fn.drawBody(true);
        return;
      }
    }
    setSpacers(first, last, total, top, virtualTop, h);
    if (m.selected) table.setAttribute('aria-activedescendant', `marxy-table-lens-${m.generation}-${m.selected.pos}-${m.selected.col}`);
    else table.removeAttribute('aria-activedescendant');
  };

  const spacerCell = (tr: HTMLTableRowElement): HTMLTableCellElement => {
    if (!tr.firstElementChild) tr.append(el('td'));
    const td = tr.firstElementChild as HTMLTableCellElement;
    td.colSpan = tableSpan(m.win) + 1;
    return td;
  };

  function setSpacers(first: number, last: number, total: number, top: number, virtualTop: number, h: number): void {
    const content = Math.min(fullHeight(m), MAX_SCROLL_PX);
    // Row `first` sits where the scale puts it: at the scroll top, less how far into the window it starts.
    const before = Math.max(0, top + (first * h - virtualTop));
    const after = Math.max(0, content - before - (last - first) * h);
    spacerCell(spacerTop).style.height = `${before}px`;
    spacerCell(spacerBottom).style.height = `${after}px`;
    void total;
  }

  fn.drawAll = (): void => {
    m.version++;
    fn.chooseWidths();
    fn.drawHead();
    fn.drawBody(true);
    fn.drawInfo();
  };

  fn.drawFoot = (): void => {
    const { win, stats, columns } = m;
    if (!m.statsOn) {
      tfoot.hidden = true;
      tfoot.replaceChildren();
      return;
    }
    tfoot.hidden = false;
    const tr = el('tr', 'marxy-table-lens-stats');
    const rn = el('th', 'marxy-table-lens-rn', 'Σ');
    rn.scope = 'row';
    rn.title = 'Column stats · from the decoded values; the file is unchanged';
    tr.append(rn);
    const fmt = (v: number | null): string => (v === null ? '—' : Number.isInteger(v) ? v.toLocaleString('en-US') : v.toLocaleString('en-US', { maximumFractionDigits: 3 }));
    if (win.first > 0) tr.append(hSpacer('td'));
    for (let c = win.first; c < win.last; c++) {
      const td = el('td');
      td.dataset.col = String(c);
      const s = stats?.[c] ?? null;
      if (s === null) {
        td.textContent = '…';
      } else {
        const line = (label: string, value: string): HTMLElement => {
          const d = el('div');
          d.append(el('span', 'marxy-table-lens-stat', label), ` ${value}`);
          return d;
        };
        if (s.numbers > 0) td.append(line('min', fmt(s.min)), line('max', fmt(s.max)), line('mean', fmt(s.mean)));
        td.append(line('count', fmt(s.count)), line('empty', fmt(s.empty + s.absent)));
      }
      tr.append(td);
    }
    if (win.last < columns) tr.append(hSpacer('td'));
    tfoot.replaceChildren(tr);
  };
}
