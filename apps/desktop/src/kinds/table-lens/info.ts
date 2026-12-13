// The line over the grid: what the table is and what was reshaped, each count a button that lists its places.
import {
  delimiterHint,
  FIELD_DECODED,
  fieldsOf,
  lineCount,
  lineOfByte,
  recordCount,
  RECORD_PENDING,
  RECORD_ROW,
  RECORD_UNREADABLE,
} from '@marxy/core/src/data/delimited.ts';
import { appHandle } from '../../commands/app-handle.ts';
import { buildAppContext } from '../../selection/bind.ts';
import { openVerbMenu, type VerbMenuRow } from '../../selection/verb-menu.ts';
import { plural } from '../../frame/dom.ts';
import { base, el, PLACES, viewLength, type Core } from './model.ts';

/** The delimiter a hint names, in words the header line can say. */
const delimiterWord = (d: string): string => (d === '\t' ? 'a tab' : `'${d}'`);

export function installInfo(m: Core): void {
  const { fn, info } = m;

  /** A count in the header line that lists its places (a menu of Jump to source rows). */
  function countButton(text: string, places: () => { readonly title: string; readonly start: number; readonly end: number }[], what: string): HTMLButtonElement {
    const b = el('button', 'marxy-table-lens-count', text);
    b.type = 'button';
    b.title = `List the ${what} · each one a Jump to source`;
    b.addEventListener('click', () => {
      const list = places();
      const rows: VerbMenuRow[] = list.slice(0, PLACES).map((p, i) => ({
        command: null,
        key: `table.place.${i}`,
        title: p.title,
        detail: 'Jump to source',
        run: () => void fn.jumpToSource(p.start, p.end),
      }));
      if (list.length > PLACES) rows.push({ command: null, key: 'table.place.more', title: `and ${plural(list.length - PLACES, 'more')}`, note: true });
      const box = b.getBoundingClientRect();
      openVerbMenu({ x: box.left, y: box.bottom, top: box.top }, buildAppContext(appHandle()), { registered: [], allActions: () => {}, rows, label: what });
    });
    return b;
  }

  const lineOf = (byte: number): number => lineOfByte(m.scan.bytes, byte);

  function recordsWhere(test: (r: number) => boolean): { title: string; start: number; end: number }[] {
    const scan = m.scan;
    const out: { title: string; start: number; end: number }[] = [];
    for (let r = 0; r < recordCount(scan) && out.length <= PLACES; r++) {
      if (test(r)) out.push({ title: `Row ${r - base(m) + 1} · line ${lineOf(scan.records.start.data[r]!)}`, start: scan.records.start.data[r]!, end: scan.records.end.data[r]! });
    }
    return out;
  }

  function fieldsWhere(test: (f: number) => boolean): { title: string; start: number; end: number }[] {
    const scan = m.scan;
    const out: { title: string; start: number; end: number }[] = [];
    for (let r = 0; r < recordCount(scan) && out.length <= PLACES; r++) {
      if (scan.records.kind.data[r] !== RECORD_ROW) continue;
      const [first, end] = fieldsOf(scan, r);
      for (let f = first; f < end && out.length <= PLACES; f++) {
        if (test(f)) out.push({ title: `Row ${r - base(m) + 1}, ${fn.headerLabel(f - first)} · line ${lineOf(scan.fields.start.data[f]!)}`, start: scan.fields.start.data[f]!, end: scan.fields.end.data[f]! });
      }
    }
    return out;
  }

  fn.drawInfo = (): void => {
    const scan = m.scan;
    const { header, sort, busy } = m;
    const parts: (string | Node)[] = [];
    const sep = (): void => {
      if (parts.length > 0) parts.push(el('span', 'marxy-table-lens-sep', ' · '));
    };
    if (!scan.done) {
      parts.push(`Reading ${m.kindWord} · ${Math.floor((scan.pos / Math.max(1, scan.bytes.length)) * 100)}% · ${plural(viewLength(m), 'row')} so far`);
    } else {
      parts.push(`Table from ${plural(lineCount(scan), 'line')} of ${m.kindWord}`);
    }
    if (scan.bom) {
      sep();
      parts.push('starts with a byte-order mark');
    }
    if (scan.loneCr > 0) {
      sep();
      parts.push('lines end in CR alone');
    }
    // The delimiter is the extension's; a file that looks like another says so and is not read again (sniffing is rejected).
    const hint = delimiterHint(scan);
    if (hint !== null) {
      sep();
      const note = el('span', 'marxy-table-lens-hint', `This file may use ${delimiterWord(hint)} between fields`);
      parts.push(note);
    }
    if (recordCount(scan) > 0 && scan.records.kind.data[0] === RECORD_ROW) {
      sep();
      const toggle = el('button', 'marxy-table-lens-count', header ? 'Row 1 used as header' : 'Row 1 is data');
      toggle.type = 'button';
      toggle.title = header ? 'Make row 1 a data row · the file is unchanged' : 'Use row 1 as the header · the file is unchanged';
      toggle.setAttribute('aria-pressed', String(header));
      toggle.dataset.action = 'header';
      toggle.addEventListener('click', () => m.lens.setHeader(!m.header));
      parts.push(toggle);
    }
    if (m.decodedFields > 0) {
      sep();
      parts.push(countButton(`${plural(m.decodedFields, 'field')} decoded`, () => fieldsWhere((f) => (m.scan.fields.flags.data[f]! & FIELD_DECODED) !== 0), 'decoded fields'));
    }
    const unreadable = scan.faults.size;
    if (unreadable > 0) {
      sep();
      parts.push(countButton(`${plural(unreadable, 'row')} unreadable`, () => recordsWhere((r) => m.scan.records.kind.data[r] === RECORD_UNREADABLE), 'unreadable rows'));
    }
    // Ragged rows, told against the field count most rows have: a short row's missing cells are absent,
    // a long row's extra fields are columns of their own; nothing is padded or trimmed.
    let usual = 0;
    let most = -1;
    for (const [count, n] of m.fieldCounts) if (n > most || (n === most && count > usual)) [usual, most] = [count, n];
    let short = 0;
    let long = 0;
    for (const [count, n] of m.fieldCounts) {
      if (count < usual) short += n;
      else if (count > usual) long += n;
    }
    const widthOf = (r: number): number => fieldsOf(m.scan, r)[1] - fieldsOf(m.scan, r)[0];
    if (short > 0) {
      sep();
      parts.push(
        countButton(
          `${plural(short, 'row')} short of ${usual} fields`,
          () => recordsWhere((r) => m.scan.records.kind.data[r] === RECORD_ROW && widthOf(r) < usual),
          'short rows (their missing cells are absent, not empty)',
        ),
      );
    }
    if (long > 0) {
      sep();
      parts.push(
        countButton(
          `${plural(long, 'row')} longer than ${usual} fields`,
          () => recordsWhere((r) => m.scan.records.kind.data[r] === RECORD_ROW && widthOf(r) > usual),
          'long rows (their extra fields are columns of their own)',
        ),
      );
    }
    const blanks = scan.blanks.length / 2;
    if (blanks > 0) {
      sep();
      parts.push(
        countButton(
          `${plural(blanks, 'blank line')} left out`,
          () => Array.from({ length: Math.min(blanks, PLACES + 1) }, (_, i) => ({ title: `Line ${lineOf(m.scan.blanks.data[i * 2]!)}`, start: m.scan.blanks.data[i * 2]!, end: m.scan.blanks.data[i * 2]! })),
          'blank lines',
        ),
      );
    }
    if (recordCount(scan) > 0 && scan.records.kind.data[recordCount(scan) - 1] === RECORD_PENDING) {
      sep();
      parts.push('the last record is unfinished');
    }
    if (sort) {
      sep();
      parts.push(`sorted by ${fn.headerLabel(sort.col)} ${sort.dir === 'asc' ? '↑' : '↓'} · the file is unchanged`);
    }
    if (busy) {
      sep();
      parts.push(busy);
    }
    sep();
    const back = el('button', 'marxy-table-lens-count', 'Source Esc');
    back.type = 'button';
    back.title = 'Back to Source at this row';
    back.dataset.action = 'source';
    back.addEventListener('click', () => void m.lens.close());
    parts.push(back);
    info.replaceChildren(...parts);
  };
}
