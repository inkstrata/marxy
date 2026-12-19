// What follows a path when a file or a folder is renamed or moved. Marxy keys much of what it knows about a file by
// its path (the reading place, Recent and pins, the kind chosen, trust, earlier copies, the notes, the encoding
// chosen); a rename that leaves one behind is a quiet loss. This is the one owner of "what follows": a rename seen by
// the watcher, and the file verbs after it, say `move(from, to)` once, and each holder that keeps something under a
// path has registered how it carries it. A holder is registered by the module that holds the state, so this file
// imports none of them and a holder imports nothing from here but the shape.

/** A file or folder now at `to` that was at `from`. A folder moves every path under it. */
export interface PathMove {
  readonly from: string;
  readonly to: string;
  /** `from` is a folder: every path inside it moves with it. */
  readonly folder: boolean;
}

/** What one holder does for a move. It may be asynchronous; a failure is reported, and the others still run. */
export type MovedHolder = (move: PathMove) => void | Promise<void>;

export interface Moved {
  /** Adds a holder under a name (for the report of a failure); returns what takes it away. */
  register(name: string, holder: MovedHolder): () => void;
  /**
   * Tells every holder, in the order they registered. Moves are carried one after another in the order they were
   * said, so a rename followed by another is never applied backwards. Settles with the names of the holders that
   * failed (none when all carried it).
   */
  move(from: string, to: string, opts?: { readonly folder?: boolean }): Promise<readonly string[]>;
}

const trimmed = (path: string): string => (path.length > 1 ? path.replace(/\/+$/, '') : path);

/**
 * Where `path` is after `move`, or null when the move leaves it where it is. The path itself or, for a folder, a path
 * under it: `/a/b` moved to `/a/c` takes `/a/b/x.md` to `/a/c/x.md` and leaves `/a/bb/x.md` alone. A case-only rename
 * (Windows, macOS) is a move like any other: the old spelling is what is held, and the new one is what it becomes.
 */
export function remap(move: PathMove, path: string): string | null {
  const from = trimmed(move.from);
  const to = trimmed(move.to);
  if (from === to) return null;
  if (path === from) return to;
  if (!move.folder) return null;
  const prefix = from.endsWith('/') ? from : `${from}/`;
  if (!path.startsWith(prefix)) return null;
  return `${to.endsWith('/') ? to : `${to}/`}${path.slice(prefix.length)}`;
}

/**
 * Whether `path` is a name the move lands on: what was kept under it described another file, now gone from that name.
 * Not true of a name the move also takes away from (a case-only rename lands on a spelling the old one did not have).
 */
export function lands(move: PathMove, path: string): boolean {
  const from = trimmed(move.from);
  const to = trimmed(move.to);
  if (from === to) return false;
  return path === to || (move.folder && path.startsWith(to.endsWith('/') ? to : `${to}/`));
}

/**
 * The record with each moved key under its new name; null when nothing changed, so a caller can keep what it has. What
 * was kept under a name the move lands on is dropped (it was another file's), and the moved entry takes its place.
 * Keys are taken from a snapshot first, so a case-only rename (`a` to `A`) cannot delete what it has just set.
 */
export function remapRecord<T>(record: Readonly<Record<string, T>>, move: PathMove): Record<string, T> | null {
  const moves: [string, string][] = [];
  const stale: string[] = [];
  for (const key of Object.keys(record)) {
    const next = remap(move, key);
    if (next !== null) moves.push([key, next]);
    else if (lands(move, key)) stale.push(key);
  }
  if (moves.length === 0 && stale.length === 0) return null;
  const out: Record<string, T> = { ...record };
  for (const key of stale) delete out[key];
  for (const [key] of moves) delete out[key];
  for (const [key, next] of moves) out[next] = record[key]!;
  return out;
}

/** The list with each moved path under its new name, later duplicates dropped; null when none moved. */
export function remapList(list: readonly string[], move: PathMove): readonly string[] | null {
  let changed = false;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const path of list) {
    const next = remap(move, path) ?? path;
    if (next !== path) changed = true;
    if (seen.has(next)) {
      changed = true;
      continue;
    }
    seen.add(next);
    out.push(next);
  }
  return changed ? out : null;
}

export function createMoved(): Moved {
  const holders = new Map<symbol, { readonly name: string; readonly holder: MovedHolder }>();
  let queue: Promise<unknown> = Promise.resolve();
  return {
    register(name, holder) {
      const id = Symbol(name);
      holders.set(id, { name, holder });
      return () => void holders.delete(id);
    },
    move(from, to, opts) {
      const move: PathMove = { from, to, folder: opts?.folder === true };
      const run = async (): Promise<readonly string[]> => {
        if (trimmed(from) === trimmed(to)) return [];
        const failed: string[] = [];
        for (const { name, holder } of [...holders.values()]) {
          try {
            await holder(move);
          } catch (e) {
            failed.push(name);
            console.warn(`marxy: ${name} could not follow ${from} to ${to}: ${String(e)}`);
          }
        }
        return failed;
      };
      const done = queue.then(run);
      queue = done.catch(() => undefined);
      return done;
    },
  };
}
