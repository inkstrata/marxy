// The filter (the Line's `=`) of an archive's page: matching files and the folders that hold them; kept in the view only.
import { visibleRows, type ArchiveNode } from '@marxy/core/src/viewer/archive.ts';
import { filterMatches, parseArchiveFilter, type ArchiveFilter } from '@marxy/core/src/viewer/archive-filter.ts';
import { plural } from '../frame/dom.ts';
import { partsGoTo, partsHere } from '../parts/cursor.ts';
import { viewerChanged } from './signal.ts';
import type { ViewerRows } from './types.ts';
import { n2, type ArchiveCtx } from './archive-state.ts';
import { composing } from '../keys/event.ts';
import { keyOwner } from '../keys/owner.ts';

export interface FilterApi {
  /** A node the filter keeps: a matching file, or a folder that holds one. */
  keeps(n: ArchiveNode): boolean;
  /** The filter's sets worked out again; true when what it keeps changed. */
  computeMatches(): boolean;
  filterChanged(asked: boolean): void;
  /** The files kept by the filter, for the page (null: no filter). */
  rowFilter: ViewerRows;
  /** The filter the archive was last kept with is taken up again, as a new page opens. */
  restoreFilter(): void;
  /** The Escape listener is let go. */
  releaseFilter(): void;
}

export function createFilter(c: ArchiveCtx): FilterApi {
  const { s, state, nodes, fileNodes, top, idOf } = c;

  const keeps = (n: ArchiveNode): boolean => !s.matched || (n.dir ? (s.holding.get(n) ?? 0) > 0 : s.matched.has(n));

  function matchesOf(f: ArchiveFilter): Set<ArchiveNode> {
    return new Set(fileNodes.filter((n) => filterMatches(f, n.entry!, c.readings.readingOf(n.entry!))));
  }

  function computeMatches(): boolean {
    const was = s.matched;
    s.matched = s.filter ? matchesOf(s.filter) : null;
    s.holding.clear();
    for (const n of s.matched ?? []) for (let up = c.parentOf.get(n); up; up = c.parentOf.get(up)) s.holding.set(up, (s.holding.get(up) ?? 0) + 1);
    if (!was || !s.matched) return was !== s.matched;
    return was.size !== s.matched.size || [...s.matched].some((n) => !was.has(n));
  }

  /** The page drawn again for the filter as it is now; the cursor stays on its entry when kept, else the first match. */
  function filterChanged(asked: boolean): void {
    // The cursor's own head when it is on this page: the page's note of it can lag a move the cursor could not make.
    const here = partsHere();
    const unit = here && here.tree === s.partsTree && here.head ? c.innerParts.entryUnitOf(here.head) : null;
    const head = unit ? nodes.get(unit.id) : s.headId ? nodes.get(s.headId) : undefined;
    s.partsTree = null;
    c.api.drawLedeHere();
    if (s.host && s.mode === 'rendered' && !state.asCard && s.page) {
      if (asked && s.listEl) s.listEl.scrollTop = 0;
      c.api.drawList();
      c.api.dimCells();
    }
    viewerChanged();
    // Readings that came since change what `reading:` keeps: the cursor moves only if its entry went.
    if (!asked && (!head || keeps(head))) return;
    // Every entry shown again: a cursor that was set stays where it was; none is set.
    if (!s.matched && !head) return;
    const first = visibleRows(top, new Set()).find((r) => !r.node.dir && keeps(r.node))?.node;
    const to = head && keeps(head) ? head : first;
    if (to) setTimeout(() => partsGoTo(idOf(to)), 0);
  }

  // Esc lets the filter go, before the cursor lets go (as a log's level filter takes it): only in this page, focused, with
  // no field, menu or dialog over it (the Escape that closes the Line is the Line's).
  const onEscape = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || composing(e) || !s.filter || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (!s.host || s.mode !== 'rendered' || state.asCard || !c.focused()) return;
    const t = e.target instanceof Element ? e.target : null;
    // A closed Line keeps the focus in its field until the page takes it: that field is not one being typed in.
    if (keyOwner() !== 'page') return;
    if (!t?.closest('dialog:not([open])') && t?.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="menu"]')) return;
    e.preventDefault();
    e.stopPropagation();
    setFilter(null);
  };

  function setFilter(query: string | null): number {
    const f = query === null ? null : parseArchiveFilter(query);
    if (f && 'error' in f) return 0;
    s.filter = f;
    state.filter = f?.text;
    if (f) document.addEventListener('keydown', onEscape, true);
    else document.removeEventListener('keydown', onEscape, true);
    computeMatches();
    filterChanged(true);
    return s.matched?.size ?? fileNodes.length;
  }

  const rowFilter: ViewerRows = {
    filter: (q) => setFilter(q),
    clear: () => void setFilter(null),
    on: () => s.filter?.text ?? null,
    test(q) {
      const f = parseArchiveFilter(q);
      if ('error' in f) return f;
      return { shown: matchesOf(f).size, total: fileNodes.length, words: fileNodes.length === 1 ? 'file' : 'files' };
    },
  };

  return {
    keeps,
    computeMatches,
    filterChanged,
    rowFilter,
    restoreFilter() {
      if (!(c.filterable && state.filter)) return;
      const f = parseArchiveFilter(state.filter);
      s.filter = 'error' in f ? null : f;
      if (s.filter) document.addEventListener('keydown', onEscape, true);
      computeMatches();
    },
    releaseFilter: () => document.removeEventListener('keydown', onEscape, true),
  };
}

/** The filter's words in the lede: "Showing 3 of 25 files, matching name:.rs." */
export function filterWords(c: ArchiveCtx): string | null {
  const { matched, filter } = c.s;
  if (!matched || !filter) return null;
  return `Showing ${n2(matched.size)} of ${plural(c.fileNodes.length, 'file')}, matching “${filter.text}”.`;
}
