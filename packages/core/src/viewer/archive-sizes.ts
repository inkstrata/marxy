// Where an archive's bytes are: by kind, by folder, and the biggest files with what each packed to. One pass over the
// listing; the lists keep only the few that rank, in a bounded structure, so an archive of 100,000 entries costs one
// walk and a few dozen rows. Pure: the page draws what this returns.
import type { ArchiveEntryLike, ArchiveListingLike } from './archive-read.ts';

/** Rows kept in each ranked list. */
export const RANKED = 10;
/** Kinds listed before the rest are folded into one row. */
export const KINDS_SHOWN = 8;

export interface KindSize {
  readonly kind: string;
  readonly files: number;
  readonly bytes: number;
}

export interface FolderSize {
  /** The folder's path, with its slash. */
  readonly path: string;
  readonly files: number;
  /** Its own files' unpacked sizes, not what its subfolders hold (so the rows never count a byte twice). */
  readonly bytes: number;
}

export interface ArchiveSizes {
  /** Kinds by bytes, largest first; past `KINDS_SHOWN` the rest is one row, "other kinds". */
  readonly kinds: readonly KindSize[];
  /** The folders holding the most bytes in files of their own, largest first. */
  readonly folders: readonly FolderSize[];
  /** The files of the largest unpacked size, largest first. */
  readonly files: readonly ArchiveEntryLike[];
  /** Files the archive names a size for, and the sum of their sizes. */
  readonly sized: number;
  /** A zip's files kept at full size (packed no smaller than unpacked): how many, and their bytes. Null with no packed sizes. */
  readonly stored: { readonly files: number; readonly bytes: number } | null;
}

/** Keeps the `limit` greatest items by `weight`, largest first, in one array that never grows past `limit`. */
export function keepLargest<T>(limit: number): { push(item: T, weight: number): void; items(): T[] } {
  const kept: { item: T; weight: number }[] = [];
  return {
    push(item, weight) {
      if (kept.length === limit && weight <= kept[limit - 1]!.weight) return;
      let at = Math.min(kept.length, limit - 1);
      // scale: the list holds at most `limit` items, so shifting is a few steps whatever the archive's size.
      while (at > 0 && kept[at - 1]!.weight < weight) {
        if (at < limit) kept[at] = kept[at - 1]!;
        at--;
      }
      kept[at] = { item, weight };
    },
    items: () => kept.map((k) => k.item),
  };
}

/** Is this zip entry kept at full size: packed, and no smaller than what it unpacks to. */
export const isStored = (e: ArchiveEntryLike): boolean => e.packed !== null && e.size !== null && e.size > 0 && e.packed >= e.size;

/** The folder an entry's path sits in, with its slash; '' at the top. */
const parentOf = (path: string): string => path.slice(0, path.lastIndexOf('/') + 1);

/** `kindOf` says what an entry reads as (the page's reading of it). */
export function archiveSizes(listing: ArchiveListingLike, kindOf: (e: ArchiveEntryLike) => string, n = RANKED): ArchiveSizes {
  const kinds = new Map<string, { files: number; bytes: number }>();
  const folders = new Map<string, { files: number; bytes: number }>();
  const top = keepLargest<ArchiveEntryLike>(n);
  let sized = 0;
  let anyPacked = false;
  let storedFiles = 0;
  let storedBytes = 0;
  for (const e of listing.entries) {
    if (e.kind !== 'file') continue;
    const bytes = e.size ?? 0;
    const k = kindOf(e);
    const kc = kinds.get(k);
    if (kc) {
      kc.files++;
      kc.bytes += bytes;
    } else kinds.set(k, { files: 1, bytes });
    const dir = parentOf(e.path);
    if (dir !== '') {
      const fc = folders.get(dir);
      if (fc) {
        fc.files++;
        fc.bytes += bytes;
      } else folders.set(dir, { files: 1, bytes });
    }
    if (e.size === null) continue;
    sized++;
    top.push(e, e.size);
    if (e.packed !== null) {
      anyPacked = true;
      if (isStored(e)) {
        storedFiles++;
        storedBytes += e.size;
      }
    }
  }
  const byBytes = [...kinds].map(([kind, v]) => ({ kind, ...v })).sort((a, b) => b.bytes - a.bytes || b.files - a.files || (a.kind < b.kind ? -1 : 1));
  const shown = byBytes.slice(0, KINDS_SHOWN);
  const rest = byBytes.slice(KINDS_SHOWN);
  if (rest.length > 0) shown.push({ kind: 'other kinds', files: rest.reduce((s, r) => s + r.files, 0), bytes: rest.reduce((s, r) => s + r.bytes, 0) });
  const biggest = keepLargest<FolderSize>(n);
  for (const [path, v] of folders) biggest.push({ path, ...v }, v.bytes);
  return { kinds: shown, folders: biggest.items(), files: top.items(), sized, stored: anyPacked ? { files: storedFiles, bytes: storedBytes } : null };
}
