// The entries of an archive's page as rows: the window of them near the view, each saying what it reads as.
import { sumWords, visibleRows, type ArchiveNode, type ArchiveRow } from '@marxy/core/src/viewer/archive.ts';
import { appendAll } from '@marxy/core/src/util/spread.ts';
import { el, plural } from '../frame/dom.ts';
import { setMarked } from '../frame/model/metadata-marks.ts';
import { n2, OVERSCAN, ROW_H, type ArchiveCtx } from './archive-state.ts';
import { sizeTitle } from '@marxy/core';

export interface RowsApi {
  computeRows(): void;
  rowWords(n: ArchiveNode): { text: string; warn: boolean };
  drawWindow(force?: boolean): void;
  drawList(): void;
  toggle(n: ArchiveNode): void;
}

export function createRows(c: ArchiveCtx): RowsApi {
  const { s, state, top, idOf, readings } = c;

  function computeRows(): void {
    s.rows = visibleRows(top, state.folded);
    if (s.matched) s.rows = s.rows.filter((r) => c.api.keeps(r.node));
    s.rowAt = new Map(s.rows.map((r, i) => [idOf(r.node), i]));
  }

  function rowWords(n: ArchiveNode): { text: string; warn: boolean } {
    if (n.dir) return { text: s.matched ? `${n2(s.holding.get(n) ?? 0)} of ${plural(n.files, 'file')}` : plural(n.files, 'file'), warn: false };
    const e = n.entry!;
    const r = readings.readingOf(e);
    const said = readings.care().get(e.index) ?? [];
    const parts: string[] = [];
    if (r.disagrees) parts.push(`${r.label}, not ${r.ext ? `a .${r.ext}` : 'its name'}`);
    for (const care of said) if (care.care !== 'not-its-name' && !(care.care === 'encrypted' && r.encrypted && parts.includes('encrypted'))) parts.push(care.words);
    if (parts.length === 0) parts.push(r.label);
    return { text: [...new Set(parts)].join(', '), warn: said.length > 0 };
  }

  function rowEl(r: ArchiveRow, i: number): HTMLElement {
    const { node, depth } = r;
    const rid = idOf(node);
    const row = el('div', node.dir ? 'marxy-arow marxy-arow-dir' : 'marxy-arow');
    row.setAttribute('role', 'row');
    row.setAttribute('aria-level', String(depth + 1));
    row.setAttribute('aria-selected', String(rid === s.headId));
    if (rid === s.headId) row.classList.add('marxy-cursor');
    if (s.runIds.has(rid)) row.classList.add('marxy-selected');
    row.style.top = `${i * ROW_H}px`;
    const nm = el('span', 'marxy-arch-nm');
    nm.setAttribute('role', 'gridcell');
    nm.style.setProperty('--marxy-arch-depth', String(depth));
    const name = el('span', 'marxy-arch-name');
    if (node.dir) {
      const open = !state.folded.has(node.path);
      row.setAttribute('aria-expanded', String(open));
      const tw = el('button', 'marxy-arch-tw');
      tw.type = 'button';
      tw.tabIndex = -1;
      tw.setAttribute('aria-expanded', String(open));
      tw.setAttribute('aria-label', `${open ? 'Fold' : 'Unfold'} ${node.name}`);
      tw.addEventListener('click', (ev) => {
        ev.stopPropagation();
        toggle(node);
      });
      nm.append(tw);
      setMarked(name, `${node.name}/`);
    } else setMarked(name, node.name);
    nm.append(name);
    const words = rowWords(node);
    const reads = el('span', words.warn ? 'marxy-arch-reads marxy-arch-warn' : 'marxy-arch-reads', words.text);
    reads.setAttribute('role', 'gridcell');
    const sz = el('span', 'marxy-arch-sz');
    sz.setAttribute('role', 'gridcell');
    const bar = el('span', 'marxy-arch-bar');
    const fill = el('i');
    const size = node.dir ? node.size : (node.entry?.size ?? 0);
    // A share of the whole, which is not known while a size is not said or an entry is not listed.
    fill.style.width = !c.sums.short && size > 0 ? `${Math.max(2, (size / c.sums.unpacked) * 100).toFixed(1)}%` : '0';
    bar.append(fill);
    const short = node.dir ? node.short : node.entry?.size === null;
    if (!short) sz.title = sizeTitle(size);
    sz.append(bar, sumWords(size, short));
    row.append(nm, reads, sz, ...c.reveal.cells(node.entry ?? null));
    row.addEventListener('dblclick', () => {
      if (node.dir) toggle(node);
      else if (node.entry) void c.api.openEntry(node.entry);
    });
    return row;
  }

  /** The rows near the view, drawn into the list's sizer; the rest are not in the page. */
  function drawWindow(force = false): void {
    const { listEl, rowsEl } = s;
    if (!listEl || !rowsEl) return;
    const height = listEl.clientHeight || 800;
    const from = Math.max(0, Math.floor(listEl.scrollTop / ROW_H) - OVERSCAN);
    const to = Math.min(s.rows.length, Math.ceil((listEl.scrollTop + height) / ROW_H) + OVERSCAN);
    if (!force && from === s.drawnFrom && to === s.drawnTo) return;
    s.drawnFrom = from;
    s.drawnTo = to;
    s.drawnRows.clear();
    const out: HTMLElement[] = [];
    const files: number[] = [];
    for (let i = from; i < to; i++) {
      const r = s.rows[i]!;
      const row = rowEl(r, i);
      s.drawnRows.set(idOf(r.node), row);
      out.push(row);
      if (!r.node.dir && r.node.entry) files.push(r.node.entry.index);
    }
    rowsEl.replaceChildren();
    appendAll(rowsEl, out);
    readings.want(files);
  }

  function drawList(): void {
    if (s.sheet) {
      computeRows();
      s.sheet.layout();
      return;
    }
    if (!s.rowsEl) return;
    computeRows();
    s.rowsEl.style.height = `${s.rows.length * ROW_H}px`;
    drawWindow(true);
  }

  function toggle(n: ArchiveNode): void {
    if (state.folded.has(n.path)) state.folded.delete(n.path);
    else state.folded.add(n.path);
    drawList();
  }

  return { computeRows, rowWords, drawWindow, drawList, toggle };
}
