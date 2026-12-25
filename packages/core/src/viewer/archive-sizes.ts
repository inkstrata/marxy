// Where an archive's bytes are: by kind, by folder, and the biggest files with what each packed to. One pass over the
// listing; the lists keep only the few that rank, in a bounded structure, so an archive of 100,000 entries costs one
// walk and a few dozen rows. Pure: the page draws what this returns.
import { listedPartly, type ArchiveNode } from './archive.ts';
import type { ArchiveEntryLike, ArchiveListingLike } from './archive-read.ts';

/** Rows kept in each ranked list. */
export const RANKED = 10;
/** Kinds listed before the rest are folded into one row. */
export const KINDS_SHOWN = 8;

export interface KindSize {
  readonly kind: string;
  readonly files: number;
  readonly bytes: number;
  /** A size among them is not said, so `bytes` is only a part. */
  readonly short: boolean;
}

export interface FolderSize {
  /** The folder's path, with its slash. */
  readonly path: string;
  /** Files below it, at any depth. */
  readonly files: number;
  /** Their unpacked sizes: everything below the folder. */
  readonly bytes: number;
  /** A size among them is not said, so `bytes` is only a part. */
  readonly short: boolean;
}

export interface ArchiveSizes {
  /** Kinds by bytes, largest first; past `KINDS_SHOWN` the rest is one row, "other kinds". */
  readonly kinds: readonly KindSize[];
  /** The folders with the most bytes below them, largest first; a folder that only wraps one folder holding all its bytes is left out. */
  readonly folders: readonly FolderSize[];
  /** The files of the largest unpacked size, largest first. */
  readonly files: readonly ArchiveEntryLike[];
  /** Files whose packed size is no smaller than their unpacked size (a zip keeps no more than that): how many, and their bytes. Null with no packed sizes. */
  readonly noSmaller: { readonly files: number; readonly bytes: number } | null;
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

/** Did packing leave this entry no smaller than it unpacks to (stored, or deflate that did not help). */
export const packsNoSmaller = (e: ArchiveEntryLike): boolean => e.packed !== null && e.size !== null && e.size > 0 && e.packed >= e.size;

/** `kindOf` says what an entry reads as (the page's reading of it); `tree` is the listing's tree, whose folders carry their totals. */
export function archiveSizes(listing: ArchiveListingLike, kindOf: (e: ArchiveEntryLike) => string, tree: ArchiveNode, n = RANKED): ArchiveSizes {
  const partly = listedPartly(listing);
  const kinds = new Map<string, { files: number; bytes: number; short: boolean }>();
  const top = keepLargest<ArchiveEntryLike>(n);
  let anyPacked = false;
  let plainFiles = 0;
  let plainBytes = 0;
  for (const e of listing.entries) {
    if (e.kind !== 'file') continue;
    const bytes = e.size ?? 0;
    const k = kindOf(e);
    const kc = kinds.get(k);
    if (kc) {
      kc.files++;
      kc.bytes += bytes;
      kc.short ||= e.size === null;
    } else kinds.set(k, { files: 1, bytes, short: partly || e.size === null });
    if (e.size === null) continue;
    top.push(e, e.size);
    if (e.packed !== null) {
      anyPacked = true;
      if (packsNoSmaller(e)) {
        plainFiles++;
        plainBytes += e.size;
      }
    }
  }
  const byBytes = [...kinds].map(([kind, v]) => ({ kind, ...v })).sort((a, b) => b.bytes - a.bytes || b.files - a.files || (a.kind < b.kind ? -1 : 1));
  const shown = byBytes.slice(0, KINDS_SHOWN);
  const rest = byBytes.slice(KINDS_SHOWN);
  if (rest.length > 0) shown.push({ kind: 'other kinds', files: rest.reduce((s, r) => s + r.files, 0), bytes: rest.reduce((s, r) => s + r.bytes, 0), short: rest.some((r) => r.short) });
  const biggest = keepLargest<FolderSize>(n);
  // Each folder of the tree once; its totals were summed when the tree was made.
  const walk = (at: ArchiveNode): void => {
    for (const k of at.kids.values()) {
      if (!k.dir) continue;
      // A folder holding all its bytes in one folder only wraps it: the list shows where the bytes split.
      if (k.size > 0 && !hasKidHolding(k)) biggest.push({ path: k.path, files: k.files, bytes: k.size, short: k.short }, k.size);
      walk(k);
    }
  };
  walk(tree);
  return { kinds: shown, folders: biggest.items(), files: top.items(), noSmaller: anyPacked ? { files: plainFiles, bytes: plainBytes } : null };
}

/** Does one folder below `n` hold all of `n`'s bytes? */
function hasKidHolding(n: ArchiveNode): boolean {
  for (const k of n.kids.values()) if (k.dir && k.size === n.size) return true;
  return false;
}
