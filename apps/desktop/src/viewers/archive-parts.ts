// The cursor's parts of an archive's page: its entries as a tree of units, the preview's parts spliced under their entry.
import { sortedKids, type ArchiveNode } from '@marxy/core/src/viewer/archive.ts';
import { treeParts } from '../parts/moves.ts';
import type { PartTree, PartUnit } from './types.ts';
import { ROW_H, type ArchiveCtx } from './archive-state.ts';

export interface PartsApi {
  /** The entries as the cursor's parts: every folder and file, folded or not; a folder holds its own. */
  entryParts(): PartTree;
}

export function createParts(c: ArchiveCtx): PartsApi {
  const { s, state, top, tree, nodes, parentOf, idOf, innerParts, reveal } = c;

  /** The row of `rid` on the page, its folders unfolded first and the list scrolled to it; null when it is not drawn. */
  function rowFor(rid: string): HTMLElement | null {
    if (!s.host || s.mode !== 'rendered' || state.asCard || (!s.listEl && !s.sheet)) return null;
    const n = nodes.get(rid);
    if (!n) return null;
    let unfolded = false;
    for (let up = parentOf.get(n); up && up !== top && up !== tree; up = parentOf.get(up)) unfolded = state.folded.delete(up.path) || unfolded;
    if (unfolded) c.api.drawList();
    if (s.sheet) return s.sheet.reveal(rid);
    const { listEl } = s;
    if (!listEl) return null;
    const at = s.rowAt.get(rid);
    if (at === undefined) return null;
    const view = listEl.clientHeight || 800;
    if (at * ROW_H < listEl.scrollTop || (at + 1) * ROW_H > listEl.scrollTop + view) listEl.scrollTop = Math.max(0, at * ROW_H - view / 3);
    c.api.drawWindow();
    return s.drawnRows.get(rid) ?? null;
  }

  /** A lone gzip's one file: its parts are the page's, at the top. */
  function oneFileParts(): PartTree {
    const n = c.byIndex.get(0);
    const kid = n ? idOf(n) : '';
    return {
      top: () => innerParts.spliced(null, kid),
      find: (fid) => innerParts.get(fid) ?? null,
      parent: (u) => innerParts.up(u.id),
      start: () => innerParts.spliced(null, kid)[0] ?? null,
      readOnly: true,
      drawn: (u) => u.el(),
      mark: (head, run) => innerParts.markInner(head, run),
    };
  }

  function entryParts(): PartTree {
    if (s.partsTree) return s.partsTree;
    if (c.single) return (s.partsTree = oneFileParts());
    const level = (n: ArchiveNode): PartUnit[] =>
      sortedKids(n).filter(c.api.keeps).map((k) => {
        const kids = k.dir ? level(k) : [];
        const entry = k.entry;
        const kid = idOf(k);
        const unit: PartUnit = {
          id: kid,
          label: k.dir ? `folder ${k.name}` : `entry ${k.name}`,
          address: `!/${k.path}`,
          get children() {
            if (k.dir) return kids.length > 0 ? kids : undefined;
            const got = innerParts.spliced(unit, kid);
            return got.length > 0 ? got : undefined;
          },
          el: () => rowFor(kid),
          stored: () => k.path,
          open: !k.dir && entry ? () => c.api.openEntry(entry) : undefined,
          ...(entry ? { xray: reveal.xray(entry) } : {}),
        };
        return unit;
      });
    const units = level(top);
    const base = innerParts.building(() => treeParts(units, {
      readOnly: true,
      // The first row in view.
      start: () => {
        const tile = s.sheet?.firstInView();
        if (tile) return s.partsTree?.find(tile) ?? units[0] ?? null;
        const first = s.rows[s.listEl ? Math.floor(s.listEl.scrollTop / ROW_H) : 0];
        return (first ? s.partsTree?.find(idOf(first.node)) : null) ?? units[0] ?? null;
      },
    }));
    s.partsTree = {
      ...base,
      find: (fid) => innerParts.get(fid) ?? base.find(fid),
      parent: (u) => (innerParts.has(u.id) ? innerParts.up(u.id) : base.parent(u)),
      // A repaint or a click asks this, not el(): only a move unfolds a folder to reach its entry.
      drawn: (u) => (s.sheet ? s.sheet.drawn(u.id) : s.drawnRows.get(u.id)) ?? (innerParts.has(u.id) ? u.el() : null),
      mark(head, run) {
        innerParts.markInner(head, run);
        const owner = head ? innerParts.entryUnitOf(head) : null;
        s.headId = owner?.id ?? null;
        s.runIds = new Set(run.map((u) => u.id));
        for (const [rid, row] of s.drawnRows) {
          row.setAttribute('aria-selected', String(rid === s.headId));
          // Inside the preview, its entry's row stays picked out, the cursor being in the preview.
          row.classList.toggle('marxy-cursor', rid === s.headId && innerParts.innerId() === null);
          row.classList.toggle('marxy-selected', s.runIds.has(rid) || (rid === s.headId && innerParts.innerId() !== null));
        }
        s.sheet?.mark(s.headId, s.runIds, innerParts.innerId() !== null);
        c.api.litCell();
        c.api.drawHead();
        c.api.wantPreview(s.headId ? (nodes.get(s.headId) ?? null) : null);
      },
      fold(u) {
        const n = nodes.get(u.id);
        if (!n?.dir) return false;
        c.api.toggle(n);
        return true;
      },
    };
    return s.partsTree;
  }

  return { entryParts };
}
