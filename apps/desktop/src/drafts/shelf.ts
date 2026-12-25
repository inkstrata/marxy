// The drafts' files: `draft-01` to `draft-99` in Marxy's data folder, one per document with unsaved changes. The shell has no
// delete, so a draft that is done with is an empty file, and the next one takes its place.
//
// Two rules keep one draft from being written over another. A number is claimed with a write that only makes (`writeFileNew`)
// or only replaces an empty file; a draft of this shelf's own is written over, or emptied, only while the file still holds
// what this shelf last wrote there. A write refused for either reason takes the next number. The shell's write is whole or
// it is not there, so whatever fails, the last whole draft stays. One write at a time.

export const DRAFT_NUMBERS = 99;
/** Every draft together, those waiting for an answer among them. */
export const DRAFTS_BYTES = 64 * 1024 * 1024;

export interface ShelfShell {
  readDir(dir: string): Promise<readonly { readonly path: string; readonly size: number; readonly isDir: boolean }[]>;
  /** A file's bytes, without arming the stale-write guard. */
  peekFile(path: string): Promise<Uint8Array>;
  /** Refused as `changed` when the file is not `expected`. */
  writeFileAtomic(path: string, bytes: Uint8Array, expected?: Uint8Array): Promise<void>;
  /** Refused as `exists` when anything has the name. */
  writeFileNew(path: string, bytes: Uint8Array): Promise<void>;
}

/** A draft on the shelf: its number, and the bytes known to be there. */
export interface Slot {
  readonly number: number;
  readonly bytes: Uint8Array;
}

export type PutResult =
  | { readonly result: 'kept'; readonly slot: Slot }
  /** No number, or no room, is left for it. The draft that was there stays. */
  | { readonly result: 'full' }
  | { readonly result: 'failed'; readonly error: unknown };

export interface Shelf {
  /** `bytes` in `slot`, or at a number of its own when it has none or another program changed what `slot` held. */
  put(slot: Slot | null, bytes: Uint8Array): Promise<PutResult>;
  /** `bytes` in place of the draft in `slot`, and nowhere else: `changed`, and nothing is written, when the file no longer holds it. */
  rewrite(slot: Slot, bytes: Uint8Array): Promise<PutResult | { readonly result: 'changed' }>;
  /** The draft in `slot` is done with. A file that no longer holds it is left alone. */
  empty(slot: Slot): Promise<{ readonly result: 'emptied' | 'changed' } | { readonly result: 'failed'; readonly error: unknown }>;
  /** Every draft that holds something, read now; one that cannot be read is said by its error. */
  read(): Promise<{ readonly drafts: readonly Slot[]; readonly errors: readonly unknown[] }>;
  /** Resolves when every call made so far is done. */
  settled(): Promise<void>;
}

const NAME = /^draft-(\d\d)$/;
const NONE = new Uint8Array(0);
const code = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;

export const draftName = (number: number): string => `draft-${String(number).padStart(2, '0')}`;

/** Whether `name` is one of the shelf's files. */
export const isDraftName = (name: string): boolean => NAME.test(name) && name !== 'draft-00';

export function createShelf(shell: ShelfShell, dataDir: () => Promise<string>): Shelf {
  let queue: Promise<unknown> = Promise.resolve();
  const queued = <T>(job: () => Promise<T>): Promise<T> => {
    const run = queue.then(job, job);
    queue = run.catch(() => undefined);
    return run;
  };
  const pathOf = async (number: number): Promise<string> => `${(await dataDir()).replace(/[\\/]+$/, '')}/${draftName(number)}`;

  /** How long the file of each number is, as last listed or written here; a number not in it has no file. */
  let sizes: Map<number, number> | null = null;

  async function list(): Promise<Map<number, number>> {
    const found = new Map<number, number>();
    let entries: Awaited<ReturnType<ShelfShell['readDir']>> = [];
    try {
      entries = await shell.readDir((await dataDir()).replace(/[\\/]+$/, ''));
    } catch (e) {
      // No data folder yet: the first write makes it.
      if (code(e) !== 'not-found') throw e;
    }
    for (const entry of entries) {
      const name = entry.path.split(/[\\/]/).pop() ?? '';
      // A folder with the name takes its number, and is never empty.
      if (isDraftName(name)) found.set(Number(name.slice(-2)), entry.isDir ? 1 : entry.size);
    }
    return found;
  }

  const roomFor = (known: Map<number, number>, bytes: number, instead: number): boolean => {
    let total = bytes - instead;
    for (const size of known.values()) total += size;
    return total <= DRAFTS_BYTES;
  };

  async function claim(bytes: Uint8Array): Promise<PutResult> {
    const known = (sizes ??= await list());
    if (!roomFor(known, bytes.length, 0)) return { result: 'full' };
    for (let number = 1; number <= DRAFT_NUMBERS; number++) {
      const size = known.get(number);
      if (size !== undefined && size > 0) continue;
      const path = await pathOf(number);
      try {
        if (size === undefined) await shell.writeFileNew(path, bytes);
        else await shell.writeFileAtomic(path, bytes, NONE);
        known.set(number, bytes.length);
        return { result: 'kept', slot: { number, bytes } };
      } catch (error) {
        // Another running copy has it: the next one.
        if (code(error) !== 'exists' && code(error) !== 'changed') return { result: 'failed', error };
        known.set(number, 1);
      }
    }
    // Looked at again the next time: what took the numbers may have let go of some.
    sizes = null;
    return { result: 'full' };
  }

  async function over(slot: Slot, bytes: Uint8Array): Promise<PutResult | { readonly result: 'changed' }> {
    const known = (sizes ??= await list());
    if (!roomFor(known, bytes.length, slot.bytes.length)) return { result: 'full' };
    try {
      await shell.writeFileAtomic(await pathOf(slot.number), bytes, slot.bytes);
    } catch (error) {
      if (code(error) !== 'changed') return { result: 'failed', error };
      // What is there now is another's (or was thrown away by another copy): left as it is.
      known.set(slot.number, 1);
      return { result: 'changed' };
    }
    known.set(slot.number, bytes.length);
    return { result: 'kept', slot: { number: slot.number, bytes } };
  }

  return {
    put: (slot, bytes) =>
      queued(async () => {
        try {
          const put = slot === null ? null : await over(slot, bytes);
          return put === null || put.result === 'changed' ? await claim(bytes) : put;
        } catch (error) {
          return { result: 'failed', error };
        }
      }),
    rewrite: (slot, bytes) => queued(() => over(slot, bytes).catch((error: unknown) => ({ result: 'failed' as const, error }))),
    empty: (slot) =>
      queued(async () => {
        try {
          await shell.writeFileAtomic(await pathOf(slot.number), NONE, slot.bytes);
          sizes?.set(slot.number, 0);
          return { result: 'emptied' };
        } catch (error) {
          return code(error) === 'changed' ? { result: 'changed' } : { result: 'failed', error };
        }
      }),
    read: () =>
      queued(async () => {
        const known = (sizes = await list());
        const drafts: Slot[] = [];
        const errors: unknown[] = [];
        for (const [number, size] of [...known].sort(([a], [b]) => a - b)) {
          if (size === 0) continue;
          try {
            const bytes = await shell.peekFile(await pathOf(number));
            if (bytes.length > 0) drafts.push({ number, bytes });
          } catch (error) {
            errors.push(error);
          }
        }
        return { drafts, errors };
      }),
    settled: () => queue.then(() => undefined),
  };
}
