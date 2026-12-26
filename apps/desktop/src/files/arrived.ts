// What came into the projects lately, for a page whose file has gone. A file moved to another disk is a copy and a removal, so
// no watch can say where it went (`files/heard.ts`), and a file alike is not the same file: nothing follows by its bytes. But
// when exactly one file that came about then has the very bytes, the page's notice offers it (`document/gone.ts`), and the
// reader decides.
//
// New is what the index says is new: a file a watched root did not hold before (`IndexPatch.added`). A copy is made before the
// file it was made from goes, so one that came shortly before counts too. No folder is listed for this, and only files of the
// lost one's size are read, within a budget.
import { fileKey, isUnderRoot, relativePath } from '@marxy/core';
import type { IndexService } from '../index/service.ts';

export interface ArrivalsDeps {
  readonly index: Pick<IndexService, 'subscribe'>;
  /** Whether the file at `path` has the very bytes `bytes`, read without the reader having opened it. */
  holds(path: string, bytes: Uint8Array): Promise<boolean>;
  /** Whether a page of the window has the file already: it needs no offer. */
  shown(path: string): boolean;
  now?(): number;
}

/** A new file with the bytes of one that has gone: its path, and what to call it (from the top of the project both are in, else whole). */
export interface Arrival {
  readonly path: string;
  readonly name: string;
}

export interface Arrivals {
  /**
   * The one new file that has `bytes`, the last of `path`, which went at `gone` (`performance.now`). Null when none
   * has, when more than one has, and when that could not be told: too many came, or too much would be read.
   */
  same(path: string, bytes: Uint8Array, gone: number): Promise<Arrival | null>;
  /** `cb` is called when the answer of `same` may be another: a file came, or one that came was written or went. */
  onChange(cb: () => void): () => void;
  stop(): void;
}

/** How long before a file goes its copy may have come: a folder is copied whole before the first of it is removed. */
export const BEFORE_MS = 60_000;
/** The most files remembered; past it the oldest are forgotten, and nothing is offered for a file that went when one of them came. */
export const REMEMBERED = 1000;
/** The most read for one answer: files of the size, and bytes of them all together. */
export const READ_FILES = 8;
export const READ_BYTES = 64 * 1024 * 1024;

export function createArrivals(deps: ArrivalsDeps): Arrivals {
  const now = deps.now ?? (() => performance.now());
  /** What came, oldest first, by `fileKey`. */
  const came = new Map<string, { readonly path: string; readonly root: string; size: number; readonly when: number }>();
  /** When the newest file forgotten had come. */
  let forgotten = -Infinity;
  const listeners = new Set<() => void>();

  const off = deps.index.subscribe((_, patch) => {
    if (!patch) return;
    let changed = false;
    const added = new Set(patch.added);
    for (const { path, root, size } of patch.upserted) {
      const key = fileKey(path);
      const known = came.get(key);
      if (known) known.size = size;
      else if (added.has(path)) came.set(key, { path, root, size, when: now() });
      else continue;
      changed = true;
    }
    for (const path of patch.removed) if (came.delete(fileKey(path))) changed = true;
    for (const [key, { when }] of came) {
      if (came.size <= REMEMBERED) break;
      came.delete(key);
      forgotten = when;
    }
    if (changed) for (const cb of [...listeners]) cb();
  });

  return {
    async same(path, bytes, gone) {
      const from = gone - BEFORE_MS;
      // Every empty file has the bytes of any other.
      if (bytes.length === 0 || forgotten >= from) return null;
      const alike = [...came.values()].filter((f) => f.size === bytes.length && f.when >= from && fileKey(f.path) !== fileKey(path));
      if (alike.length > READ_FILES || alike.length * bytes.length > READ_BYTES) return null;
      let found: (typeof alike)[number] | null = null;
      for (const file of alike) {
        const holds = await deps.holds(file.path, bytes).catch(() => null);
        // One that cannot be read may be the file, or a second of it.
        if (holds === null) return null;
        if (!holds) continue;
        if (found) return null;
        found = file;
      }
      if (found === null || deps.shown(found.path)) return null;
      return { path: found.path, name: isUnderRoot(path, found.root) ? relativePath(found.root, found.path) : found.path };
    },
    onChange(cb) {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    stop() {
      off();
      listeners.clear();
    },
  };
}
