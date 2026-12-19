// The table view's model, with no DOM: which column a header sorts by, the order of a listing's rows under it, the words of
// a row's cells, and the view a page was left in (so Back finds it again). The page (page.ts) draws it.
import { readAsWords } from '../frame/model/places.ts';
import { modifiedWords } from '../frame/model/metadata.ts';
import { sizeWords } from '../frame/model/versions.ts';
import type { Row } from './model.ts';

export type SortKey = 'name' | 'kind' | 'size' | 'changed';

export interface Sort {
  readonly key: SortKey;
  readonly desc: boolean;
}

/** Folder order: the name order the columns list in, folders first. */
export const DEFAULT_SORT: Sort = { key: 'name', desc: false };

/** The headers, left to right. */
export const HEADERS: readonly { readonly key: SortKey; readonly label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'kind', label: 'Kind' },
  { key: 'size', label: 'Size' },
  { key: 'changed', label: 'Changed' },
];

/** What a click on header `key` does to `now`: the same header turns the order round; another starts at its natural end (the biggest and the newest first). */
export function nextSort(now: Sort, key: SortKey): Sort {
  if (now.key === key) return { key, desc: !now.desc };
  return { key, desc: key === 'size' || key === 'changed' };
}

/** What a missing cell is drawn as: a dash, never a 0 that would pass for a real size or date. */
export const NONE = '\u2014';

/** A row's kind in words; null where the listing says nothing (a name the system would not describe). */
export function kindWords(row: Row): string | null {
  if (row.kind === 'folder') return 'folder';
  if (row.kind !== 'file' || !row.entry) return null;
  return readAsWords(row.entry.path).words;
}

/** A file's size in bytes; null for a folder (the listing does not total one) and for a size that cannot be real. */
export function sizeOfRow(row: Row): number | null {
  const e = row.entry;
  return row.kind === 'file' && e && Number.isFinite(e.size) && e.size >= 0 ? e.size : null;
}

/** When a row changed, in ms; null for a date the system did not give (0 is not a date) or one that cannot be real. */
export function changedOfRow(row: Row): number | null {
  const e = row.entry;
  return e && row.kind !== 'noaccess' && Number.isFinite(e.mtimeMs) && e.mtimeMs > 0 ? e.mtimeMs : null;
}

export const kindCell = (row: Row): string => kindWords(row) ?? NONE;
export const sizeCell = (row: Row): string => {
  const n = sizeOfRow(row);
  return n === null ? NONE : sizeWords(n);
};
export const changedCell = (row: Row): string => {
  const ms = changedOfRow(row);
  return ms === null ? NONE : modifiedWords(ms);
};

// One collator for the kinds' words (the names keep the explorer's own order, `folderOrder`).
const KINDS = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

/**
 * `base` (a listing's rows in folder order) in the order `sort` asks for, folders always first. Name is folder order itself,
 * or each half of it turned round; the others sort the folders and the files each by the cell, a row with no value after
 * those with one in either direction, and rows that tie stay in folder order. One pass of work for a listing, a hidden-names
 * change or a click on a header; never for a key.
 */
export function sortRows(base: readonly Row[], sort: Sort): readonly Row[] {
  if (sort.key === 'name') {
    if (!sort.desc) return base;
    const folders: Row[] = [];
    const rest: Row[] = [];
    for (const r of base) (r.entry?.isDir ? folders : rest).push(r);
    return [...folders.reverse(), ...rest.reverse()];
  }
  const n = base.length;
  const text = sort.key === 'kind' ? base.map((r) => kindWords(r)) : null;
  const num = sort.key === 'size' ? base.map(sizeOfRow) : sort.key === 'changed' ? base.map(changedOfRow) : null;
  const dir = sort.desc ? -1 : 1;
  const order = Array.from({ length: n }, (_, i) => i);
  order.sort((a, b) => {
    const fa = base[a]!.entry?.isDir ? 0 : 1;
    const fb = base[b]!.entry?.isDir ? 0 : 1;
    if (fa !== fb) return fa - fb;
    const va = num ? num[a]! : text![a]!;
    const vb = num ? num[b]! : text![b]!;
    if (va === null || vb === null) return va === vb ? a - b : va === null ? 1 : -1;
    const c = num ? (va as number) - (vb as number) : KINDS.compare(va as string, vb as string);
    return c !== 0 ? c * dir : a - b;
  });
  return order.map((i) => base[i]!);
}

/** The view a page was left in: a table or columns, how the table is sorted, whether hidden names were shown, and the row the cursor was on in the column of the page's own folder. */
export interface View {
  readonly table: boolean;
  readonly sort: Sort;
  /** Whether hidden names were switched on. */
  readonly hidden?: boolean;
  /** The key of the row the cursor was on in the last column the address names; null or absent when on nothing. */
  readonly cursor?: string | null;
  /** The page was gone into with a step: the cursor starts on the folder's first row once it has listed. */
  readonly first?: boolean;
}

// The page is made afresh when its tab comes back (Back from a file opened in the pane), so the view it was left in is
// kept here, by the address the tab shows: a few, the oldest let go.
const KEPT = 32;
const views = new Map<string, View>();

export function viewOf(subject: string | null): View | undefined {
  return views.get(subject ?? '');
}

export function keepView(subject: string | null, view: View): void {
  const key = subject ?? '';
  views.delete(key);
  views.set(key, view);
  if (views.size > KEPT) views.delete(views.keys().next().value!);
}
