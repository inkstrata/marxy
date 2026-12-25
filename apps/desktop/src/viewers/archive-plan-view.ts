// The plan of an archive's page: its contents to scale, a cell for each file or folder, and the line under it.
import { type ArchiveNode } from '@marxy/core/src/viewer/archive.ts';
import { archivePlan, type PlanInput } from '@marxy/core/src/viewer/archive-plan.ts';
import { basename } from '@marxy/core/src/index-model/paths.ts';
import type { ArchiveEntry } from '@marxy/shell-api';
import { el, plural } from '../frame/dom.ts';
import { setMarked, spokenText } from '../frame/model/metadata-marks.ts';
import { partsGoTo } from '../parts/cursor.ts';
import { entriesSwitch } from './archive-sheet.ts';
import { n2, type ArchiveCtx } from './archive-state.ts';
import { sizeWords } from '@marxy/core';

export interface PlanApi {
  drawPlan(): void;
  dimCells(): void;
  litCell(): void;
}

export function createPlanView(c: ArchiveCtx): PlanApi {
  const { s, state, wrap, top, nodes, byIndex, listing, sums, shown, idOf, readings, pictures } = c;

  const planInputs: PlanInput[] = listing.entries.map((e) => ({
    path: shown(e.path),
    size: e.size ?? 0,
    packed: e.packed ?? e.size ?? 0,
    isDir: e.kind === 'dir',
    index: e.index,
  }));

  /** The cell that stands for `n`: its own, else the gathered cell of its folder, else the nearest folder's. */
  function cellOf(n: ArchiveNode): number {
    if (!n.dir && n.entry) {
      const own = s.cells.findIndex((cell) => cell.kind === 'file' && cell.index === n.entry!.index);
      if (own >= 0) return own;
      const folder = shown(n.path.slice(0, n.path.lastIndexOf('/') + 1));
      const gathered = s.cells.findIndex((cell) => cell.kind === 'gathered' && cell.path === folder);
      if (gathered >= 0) return gathered;
    }
    for (let at: ArchiveNode | undefined = n; at && at !== top; at = c.parentOf.get(at)) {
      if (!at.dir) continue;
      const p = shown(at.path);
      const hit = s.cells.findIndex((cell) => cell.kind === 'folder' && cell.path === p);
      if (hit >= 0) return hit;
    }
    return -1;
  }

  function dimCells(): void {
    s.cells.forEach((cell, i) => {
      let n: ArchiveNode | undefined;
      if (cell.kind === 'file') n = byIndex.get(cell.index!);
      else {
        const full = wrap ? wrap.path + cell.path : cell.path;
        n = full === '' || full === wrap?.path ? top : nodes.get(full);
      }
      s.cellEls[i]?.classList.toggle('marxy-arch-cell-dim', s.matched !== null && (!n || !c.api.keeps(n)));
    });
  }

  function drawPlan(): void {
    const { planEl } = s;
    if (!planEl) return;
    const box = { w: planEl.clientWidth, h: planEl.clientHeight };
    s.cells = archivePlan(planInputs, box, { scale: state.scale });
    s.cellEls.length = 0;
    planEl.replaceChildren();
    for (const cell of s.cells) {
      const div = el('div', 'marxy-arch-cell');
      div.style.left = `${cell.x}px`;
      div.style.top = `${cell.y}px`;
      div.style.width = `${cell.w}px`;
      div.style.height = `${cell.h}px`;
      const full = cell.kind === 'gathered' ? cell.path : wrap ? wrap.path + cell.path : cell.path;
      const n = cell.kind === 'file' ? byIndex.get(cell.index!) : cell.kind === 'folder' ? nodes.get(full) : undefined;
      const e = cell.kind === 'file' ? listing.entries[cell.index!] : undefined;
      if (cell.kind === 'folder') div.classList.add(cell.frame ? 'marxy-arch-cell-frame' : 'marxy-arch-cell-folder');
      if (cell.kind === 'gathered') div.classList.add('marxy-arch-cell-more');
      if (e?.encrypted) div.classList.add('marxy-arch-cell-enc');
      else if (e && readings.care().has(e.index)) div.classList.add('marxy-arch-cell-warn');
      const name = cell.kind === 'gathered' ? `${n2(cell.count)} more` : cell.kind === 'folder' ? `${basename(cell.path.replace(/\/$/, ''))}/` : basename(cell.path);
      div.title = `${cell.kind === 'gathered' ? `${plural(cell.count, 'small thing')} in ${shown(cell.path) || 'the top'}` : spokenText(shown(full))}, ${sizeWords(cell.bytes)}`;
      const pic = cell.kind === 'file' ? pictures.get(cell.index!) : undefined;
      if (pic) {
        div.classList.add('marxy-arch-cell-pic');
        div.append(pic);
      } else if (cell.w >= 46 && cell.h >= 15) {
        const label = el('b', 'marxy-arch-cell-name');
        setMarked(label, name);
        div.append(label);
        if (cell.w >= 60 && (cell.frame ? cell.w >= 120 : cell.h >= 32)) div.append(el('i', 'marxy-arch-cell-size', sizeWords(cell.bytes)));
      }
      div.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const target = n ?? (cell.kind === 'gathered' ? (nodes.get(wrap ? wrap.path + cell.path : cell.path) ?? null) : null);
        if (!target) return;
        // After the press is done, as a click on a row: the pane is focused by then, and the cursor speaks for it.
        setTimeout(() => partsGoTo(idOf(target)), 0);
      });
      s.cellEls.push(div);
      planEl.append(div);
      if (e && readings.readingOf(e).picture) pictures.want(e.index);
    }
    dimCells();
    litCell();
    drawUnder();
  }

  function litCell(): void {
    for (const cell of s.cellEls) cell.classList.remove('marxy-arch-cell-on');
    const n = s.headId ? nodes.get(s.headId) : undefined;
    c.reveal.lit(n?.entry?.index ?? null);
    if (!n) return;
    const at = cellOf(n);
    if (at >= 0) s.cellEls[at]?.classList.add('marxy-arch-cell-on');
  }

  function drawUnder(): void {
    const { underEl } = s;
    if (!underEl) return;
    underEl.replaceChildren();
    const files = listing.entries.filter((e) => e.kind === 'file');
    const value = (e: ArchiveEntry): number => (state.scale === 'packed' ? (e.packed ?? e.size ?? 0) : (e.size ?? 0));
    const total = files.reduce((sum, e) => sum + value(e), 0);
    const big = files.reduce<ArchiveEntry | null>((a, b) => (a === null || value(b) > value(a) ? b : a), null);
    const unsized = files.filter((e) => (state.scale === 'packed' ? (e.packed ?? e.size) : e.size) === null).length;
    if (total === 0) {
      // Nothing is drawn, so nothing is said of a scale.
      underEl.append(el('span', 'marxy-arch-gap'));
      return entriesSwitch(underEl, state.as!, (as) => c.api.setAs(as));
    }
    const cap = el('span', 'marxy-arch-cap', `To scale by what each thing ${state.scale === 'packed' ? 'takes in the file' : 'unpacks to'}.`);
    if (unsized > 0) cap.append(` ${plural(unsized, 'file')} whose size is not said ${unsized === 1 ? 'is' : 'are'} not drawn.`);
    else if (big && files.length > 1) {
      const nm = el('span', 'marxy-arch-capname');
      setMarked(nm, shown(big.path));
      // Of a listing that is only a part there is no whole to take a share of.
      if (sums.short) cap.append(' The largest of what is listed is ', nm, '.');
      else cap.append(' The largest is ', nm, `, ${Math.round((value(big) / total) * 100)}% of it.`);
    }
    underEl.append(cap, el('span', 'marxy-arch-gap'));
    if (!c.packedKnown) return entriesSwitch(underEl, state.as!, (as) => c.api.setAs(as));
    underEl.append(el('span', 'marxy-arch-ctl', 'to scale by'));
    for (const [scale, words] of [['unpacked', 'unpacked'], ['packed', 'in the file']] as const) {
      const b = el('button', 'marxy-arch-opt', words);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state.scale === scale));
      b.addEventListener('click', () => {
        if (state.scale === scale) return;
        state.scale = scale;
        drawPlan();
      });
      underEl.append(b);
    }
    entriesSwitch(underEl, state.as!, (as) => c.api.setAs(as));
  }

  return { drawPlan, dimCells, litCell };
}
