// The paragraphs an RTF file was read as, put into blocks: tables from their cells and rows, lists nested by level,
// headings found by outline level, style name or size.
import type { Block, Inline } from './model.ts';
import { pushAll } from '../util/spread.ts';
import type { Rec } from './rtf-tables.ts';

/** The paragraphs read, as blocks: tables from their cells and rows, lists nested by level, headings found. */
export function assemble(recs: readonly Rec[], styles: ReadonlyMap<number, { name: string; outline: number | null }>, sizeChars: ReadonlyMap<number, number>): { blocks: Block[]; sources: Map<object, readonly [number, number]> } {
  const sources = new Map<object, readonly [number, number]>();
  const blocks: Block[] = [];
  let body = 24;
  let most = -1;
  for (const [size, count] of sizeChars) if (count > most) [body, most] = [size, count];
  const headingLevel = (r: Rec): number | null => {
    const style = styles.get(r.style);
    const outline = r.outline ?? style?.outline ?? null;
    if (outline !== null && outline >= 0 && outline < 9) return outline + 1;
    const named = style ? /^heading\s*([1-9])$/i.exec(style.name) : null;
    if (named) return Number(named[1]);
    if (style && /^title$/i.test(style.name)) return 1;
    return null;
  };
  const bySize = (r: Rec): boolean => !r.intbl && !r.list && r.chars > 0 && r.chars <= 200 && r.minSize !== Number.POSITIVE_INFINITY && r.minSize >= body * 1.15;
  const sizes = [...new Set(recs.filter(bySize).map((r) => r.minSize))].sort((a, b) => b - a);

  let table: { rows: Inline[][][]; s: number; e: number } | null = null;
  let row: Inline[][] = [];
  let rowStart = -1;
  let cell: Inline[] = [];
  let cellOpen = false;
  let lists: { list: { t: 'list'; ordered: boolean; start: number; items: Block[][] }; level: number; s: number; e: number }[] = [];

  const closeLists = (): void => {
    for (const l of lists) sources.set(l.list, [l.s, l.e]);
    lists = [];
  };
  const closeTable = (): void => {
    if (cellOpen || row.length > 0) endRow(table ? table.e : rowStart);
    if (table && table.rows.length > 0) {
      const t: Block = { t: 'table', rows: table.rows };
      sources.set(t, [table.s, table.e]);
      blocks.push(t);
    }
    table = null;
  };
  const endRow = (e: number): void => {
    if (cellOpen) {
      row.push(cell);
      cell = [];
      cellOpen = false;
    }
    if (row.length > 0) {
      table ??= { rows: [], s: rowStart, e };
      table.rows.push(row);
      table.e = e;
      sources.set(row, [rowStart, e]);
    }
    row = [];
    rowStart = -1;
  };

  for (const r of recs) {
    if (r.intbl) {
      closeLists();
      if (rowStart < 0) rowStart = r.s;
      table ??= { rows: [], s: r.s, e: r.e };
      if (r.end === 'row') {
        if (r.kids.length > 0) {
          if (cellOpen && cell.length > 0) cell.push({ t: 'br' });
          pushAll(cell, r.kids);
          cellOpen = true;
        }
        endRow(r.e);
        continue;
      }
      if (cellOpen && cell.length > 0 && r.kids.length > 0) cell.push({ t: 'br' });
      pushAll(cell, r.kids);
      cellOpen = true;
      if (r.end === 'cell') {
        row.push(cell);
        cell = [];
        cellOpen = false;
      }
      continue;
    }
    if (table || row.length > 0 || cellOpen) closeTable();
    const para: Block = { t: 'para', kids: r.kids };
    if (r.list) {
      const { level, ordered, start } = r.list;
      const popList = (): void => {
        const l = lists.pop()!;
        sources.set(l.list, [l.s, l.e]);
      };
      while (lists.length > 0 && lists[lists.length - 1]!.level > level) popList();
      let at = lists[lists.length - 1];
      // A bulleted list after a numbered one at the same level is a list of its own.
      if (at && at.level === level && at.list.ordered !== ordered) {
        popList();
        at = lists[lists.length - 1];
      }
      if (!at || at.level < level) {
        const list = { t: 'list' as const, ordered, start, items: [] as Block[][] };
        if (at) {
          const items = at.list.items;
          if (items.length > 0) items[items.length - 1]!.push(list);
          else items.push([list]);
        } else blocks.push(list);
        lists.push({ list, level, s: r.s, e: r.e });
        at = lists[lists.length - 1]!;
      }
      at.list.items.push([para]);
      for (const l of lists) l.e = r.e;
      sources.set(para, [r.s, r.e]);
      continue;
    }
    closeLists();
    const level = headingLevel(r) ?? (bySize(r) ? Math.min(6, sizes.indexOf(r.minSize) + 1) : null);
    const block: Block = level !== null ? { t: 'heading', level, kids: r.kids } : para;
    sources.set(block, [r.s, r.e]);
    blocks.push(block);
  }
  if (table || row.length > 0 || cellOpen) closeTable();
  closeLists();
  return { blocks, sources };
}
