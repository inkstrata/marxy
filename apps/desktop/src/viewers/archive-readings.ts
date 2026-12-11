// What each entry of an archive reads as: by its name at first, by its first bytes once they are asked for (in batches,
// for the rows that show), and the care each reading calls for. Owned by the archive viewer, which says when to ask and
// is told when answers came.
import { careOf, type CareSaid } from '@marxy/core/src/viewer/archive-care.ts';
import { ENCRYPTED_READING, READING_HEAD_BYTES, readingByName, readingOfHead, type EntryReading } from '@marxy/core/src/viewer/archive-reading.ts';
import type { ArchiveEntry, ArchiveListing } from '@marxy/shell-api';
import type { AppShell } from '../app-types.ts';

/** Heads asked for in one call. */
const HEADS_A_CALL = 200;

export interface ReadingsDeps {
  readonly shell: AppShell;
  readonly path: string;
  readonly listing: ArchiveListing;
  readonly alive: () => boolean;
  /** A batch of heads came and the readings and care changed. */
  readonly changed: () => void;
}

export interface Readings {
  readingOf(e: ArchiveEntry): EntryReading;
  care(): ReadonlyMap<number, readonly CareSaid[]>;
  /** Asks for the heads of these entries, once the caller has stopped asking for a moment. */
  want(indices: Iterable<number>): void;
  destroy(): void;
}

export function createReadings(d: ReadingsDeps): Readings {
  const { shell, path, listing } = d;
  const readings = new Map<number, EntryReading>();
  const byName = new Map<number, EntryReading>();
  const asked = new Set<number>();
  const pending = new Set<number>();
  let care: ReadonlyMap<number, readonly CareSaid[]> = careOf(listing, readings);
  for (const e of listing.entries) if (e.encrypted && e.kind === 'file') readings.set(e.index, ENCRYPTED_READING);
  let flushing = false;
  let flushTimer = 0;

  /** What an entry reads as now: from its bytes once they came, by its name before. */
  function readingOf(e: ArchiveEntry): EntryReading {
    const got = readings.get(e.index);
    if (got) return got;
    let r = byName.get(e.index);
    if (!r) {
      r = e.kind === 'link' ? { ...readingByName(e.path), label: 'a link, not followed', group: 'Links' } : readingByName(e.path);
      byName.set(e.index, r);
    }
    return r;
  }

  function want(indices: Iterable<number>): void {
    for (const i of indices) {
      const e = listing.entries[i];
      if (!e || e.kind !== 'file' || readings.has(i) || asked.has(i)) continue;
      pending.add(i);
    }
    if (pending.size > 0 && !flushTimer && !flushing) flushTimer = window.setTimeout(() => void flush(), 30);
  }

  async function flush(): Promise<void> {
    flushTimer = 0;
    if (flushing || !d.alive()) return;
    flushing = true;
    try {
      while (pending.size > 0 && d.alive()) {
        const batch = [...pending].slice(0, HEADS_A_CALL);
        for (const i of batch) {
          pending.delete(i);
          asked.add(i);
        }
        const heads = await shell.readArchiveHeads(path, batch.map((i) => ({ index: i, name: listing.entries[i]!.path })), READING_HEAD_BYTES).catch(() => []);
        if (!d.alive()) return;
        const got = new Set<number>();
        for (const h of heads) {
          const e = listing.entries[h.index];
          if (!e) continue;
          got.add(h.index);
          readings.set(h.index, h.refused ? readingByName(e.path) : readingOfHead(e.path, h.bytes));
        }
        // Left out past the call's budget: asked again with the next rows that show.
        for (const i of batch) if (!got.has(i) && heads.length > 0) asked.delete(i);
        care = careOf(listing, readings);
        d.changed();
      }
    } finally {
      flushing = false;
    }
  }

  return {
    readingOf,
    care: () => care,
    want,
    destroy() {
      if (flushTimer) clearTimeout(flushTimer);
      flushTimer = 0;
    },
  };
}
