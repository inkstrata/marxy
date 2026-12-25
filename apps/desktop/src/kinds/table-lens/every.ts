// Every row of the table for paper: the grid draws only the rows and the columns on the screen, in a box that scrolls.
// They are set as Read sets a table, in the grid's order and with its row numbers, to as many columns as Read draws.
import { fieldsOf, fieldValue, isValidUtf8, RECORD_ROW } from '@marxy/core/src/data/delimited.ts';
import { READING_MAX_COLUMNS } from '@marxy/core/src/reading/index.ts';
import type { EveryRow } from '../../view/every-row.ts';
import { appendText, unreadCell } from './draw.ts';
import { base, el, recordAt, typeOf, viewLength, type Core } from './model.ts';

export function everyRowOf(live: Core): EveryRow {
  // The grid's order, header and columns as they are now: what it is given next is not this table's.
  const m: Core = { ...live };
  const { scan } = m;
  const columns = Math.min(m.columns, READING_MAX_COLUMNS);
  const numeric = Array.from({ length: columns }, (_, c) => typeOf(m, c) === 'number');

  function row(k: number): HTMLTableRowElement {
    const r = recordAt(m, k);
    const tr = el('tr');
    tr.append(el('td', 'marxy-num', String(r - base(m) + 1)));
    if (scan.records.kind.data[r] !== RECORD_ROW) {
      const td = unreadCell(scan, r);
      td.colSpan = Math.max(1, columns);
      tr.className = 'marxy-records-bad';
      tr.append(td);
      return tr;
    }
    const [first, end] = fieldsOf(scan, r);
    for (let c = 0; c < columns; c++) {
      const f = first + c;
      const td = el('td', numeric[c] ? 'marxy-num' : undefined);
      if (f >= end) td.classList.add('marxy-table-lens-absent');
      else appendText(td, fieldValue(scan, f), !isValidUtf8(scan.bytes, scan.fields.start.data[f]!, scan.fields.end.data[f]!));
      tr.append(td);
    }
    return tr;
  }

  return {
    unit: 'row',
    stand: m.mount,
    count: viewLength(m),
    html: (k) => row(k).outerHTML,
    sheet() {
      const page = el('article', 'marxy-article');
      const scroll = el('div', 'marxy-reading-scroll');
      const table = el('table', 'marxy-reading-table');
      const head = el('tr');
      head.append(el('th', 'marxy-num', '#'));
      for (let c = 0; c < columns; c++) {
        const th = el('th', numeric[c] ? 'marxy-num' : undefined);
        if (m.sort?.col === c) th.setAttribute('aria-sort', m.sort.dir === 'asc' ? 'ascending' : 'descending');
        appendText(th, live.fn.headerLabel(c));
        head.append(th);
      }
      const thead = el('thead');
      thead.append(head);
      const rows = el('tbody');
      table.append(thead, rows);
      scroll.append(table);
      page.append(scroll);
      if (columns < m.columns) page.append(el('div', 'marxy-reading-foot', `The first ${columns} columns of ${m.columns.toLocaleString('en-GB')}; Table view has them all.`));
      return { page, rows };
    },
  };
}
