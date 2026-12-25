// What follows a path when a file or a folder is renamed or moved. Marxy keys much of what it knows about a file by
// its path (the reading place, Recent and pins, the tabs, the kind chosen, trust, earlier copies, the notes, how it is
// read); a rename that leaves one behind is a quiet loss. This is the one owner of "what follows": a rename seen by
// the watcher, and the file verbs after it, say `move(from, to)` once, and each holder that keeps something under a
// path has registered how it carries it. A holder is registered by the module that holds the state, so this file
// imports none of them and a holder imports nothing from here but the shape and the helpers. `scripts/check-path-holders.mjs`
// lists every module that keeps something by path, with the holder that carries it or why none does.
import { dirname, isWindowsPath, normalizePath, sameFilePath } from '@marxy/core/src/index-model/paths.ts';

/** A file or folder now at `to` that was at `from`. A folder moves every path under it. */
export interface PathMove {
  readonly from: string;
  readonly to: string;
  /** `from` is a folder: every path inside it moves with it. */
  readonly folder: boolean;
  /** The same move said a second time, once the views are on the new path: what the first left is carried, and nothing at `to` is dropped as another file's. */
  readonly again?: boolean;
}

/** What one holder does for a move. It may be asynchronous; a failure is reported, and the others still run. */
export type MovedHolder = (move: PathMove) => void | Promise<void>;

export interface Moved {
  /**
   * Adds a holder under a name (for the report of a failure); returns what takes it away. `known` gives the paths it keeps
   * something under, as far as it has read them: a holder that keeps none in memory leaves it out.
   */
  register(name: string, holder: MovedHolder, known?: () => Iterable<string>): () => void;
  /** Every path a holder says it keeps something under now (`known`), some of them more than once. */
  known(): Iterable<string>;
  /**
   * Tells every holder, in the order they registered. Moves are carried one after another in the order they were
   * said, so a rename followed by another is never applied backwards. Settles with the names of the holders that
   * failed (none when all carried it).
   */
  move(from: string, to: string, opts?: { readonly folder?: boolean; readonly again?: boolean }): Promise<readonly string[]>;
}


/**
 * What follows `from` in `path` (`''` for `from` itself, else `/rest`), or null when `path` is neither. A Windows path is
 * read as Windows reads it: `\` and `/` alike, letters of any case (`sameFilePath`, the owner of that rule); any other
 * path exactly. The rest keeps the spelling `path` has.
 */
function restAfter(from: string, path: string): string | null {
  const f = normalizePath(from);
  const p = normalizePath(path);
  if (p.length < f.length || (p.length > f.length && p[f.length] !== '/' && f !== '/')) return null;
  const head = p.slice(0, f.length);
  const same = isWindowsPath(f) ? sameFilePath(head, f) : head === f;
  return same ? p.slice(f.length) : null;
}

/** The very same path, apart from a trailing slash or a Windows `\`: nothing to move. A change of case only is a move. */
const sameSpelling = (a: string, b: string): boolean => normalizePath(a) === normalizePath(b);

/**
 * Where `path` is after `move`, or null when the move leaves it where it is. The path itself or, for a folder, a path
 * under it: `/a/b` moved to `/a/c` takes `/a/b/x.md` to `/a/c/x.md` and leaves `/a/bb/x.md` alone. A case-only rename
 * (Windows, macOS) is a move like any other: the old spelling is what is held, and the new one is what it becomes.
 */
export function remap(move: PathMove, path: string): string | null {
  if (sameSpelling(move.from, move.to)) return null;
  const rest = restAfter(move.from, path);
  if (rest === null || (rest !== '' && !move.folder)) return null;
  return `${normalizePath(move.to)}${rest}`;
}

/**
 * Whether `path` is a name the move lands on: what was kept under it described another file, now gone from that name.
 * Not true of a name the move also takes away from (a case-only rename lands on a spelling the old one did not have), and
 * never of a move repeated (`again`: the file is there now, and what is kept under its name is its own).
 */
export function lands(move: PathMove, path: string): boolean {
  if (move.again === true || sameSpelling(move.from, move.to)) return false;
  const rest = restAfter(move.to, path);
  return rest !== null && (rest === '' || move.folder);
}

/**
 * Moves the entries of `map`, keyed by path, to their new names, and answers with every name touched (moved from, moved to,
 * dropped), none when nothing changed. What was kept under a name the move lands on is dropped (it was another file's), and
 * the moved entry takes its place; with `landed` as `keep` it stays (words the reader wrote are never dropped for them). Two entries can still meet under one name (a move said again, two spellings of a
 * Windows path): `join` makes one of the moved entry and the one there, else the moved one stands.
 */
export function moveMap<V>(map: Map<string, V>, move: PathMove, join?: (moved: V, there: V) => V, landed: 'drop' | 'keep' = 'drop'): readonly string[] {
  // Read whole before anything is written, so a case-only rename (`a` to `A`) cannot delete what it has just set.
  const moves: { readonly from: string; readonly to: string; readonly value: V }[] = [];
  const stale: string[] = [];
  for (const [key, value] of map) {
    const to = remap(move, key);
    if (to === null) {
      if (landed === 'drop' && lands(move, key)) stale.push(key);
    } else if (to !== key) moves.push({ from: key, to, value });
  }
  for (const key of stale) map.delete(key);
  for (const { from } of moves) map.delete(from);
  for (const { to, value } of moves) map.set(to, join && map.has(to) ? join(value, map.get(to)!) : value);
  return [...stale, ...moves.flatMap(({ from, to }) => [from, to])];
}

/** `moveMap` for a set of paths; whether anything changed. */
export function moveSet(set: Set<string>, move: PathMove): boolean {
  const map = new Map([...set].map((path) => [path, true]));
  if (moveMap(map, move).length === 0) return false;
  set.clear();
  for (const path of map.keys()) set.add(path);
  return true;
}

/** `moveMap` for a record, which is left as it is: the record after the move, or null when nothing changed. */
export function remapRecord<T>(record: Readonly<Record<string, T>>, move: PathMove): Record<string, T> | null {
  const map = new Map(Object.entries(record));
  return moveMap(map, move).length > 0 ? Object.fromEntries(map) : null;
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

/** How long a move said is taken for the same one when it is said again: watches that hear one rename say so within a moment. */
const SAID_FOR_MS = 5000;

/** Whether two paths are in one folder: a rename that a watch of that folder alone can hear whole. */
export const sameFolder = (a: string, b: string): boolean => sameFilePath(dirname(normalizePath(a)), dirname(normalizePath(b)));

export function createMoved(now: () => number = () => performance.now()): Moved {
  const holders = new Map<symbol, { readonly name: string; readonly holder: MovedHolder; readonly known?: () => Iterable<string> }>();
  let queue: Promise<unknown> = Promise.resolve();
  /** The moves said a moment ago, with when. */
  let said: { readonly move: PathMove; readonly at: number }[] = [];
  return {
    register(name, holder, known) {
      const id = Symbol(name);
      holders.set(id, { name, holder, known });
      return () => void holders.delete(id);
    },
    *known() {
      for (const { known } of holders.values()) if (known) yield* known();
    },
    move(from, to, opts) {
      const folder = opts?.folder === true;
      // Two watches can each say one rename (a picture in both panes), with others said between. The second is the first again,
      // whoever says it: read as a move of its own, it would drop what the first has just filed under the new name as another
      // file's. Said long after, it is another file with the same name (a log rotated again).
      const at = now();
      said = said.filter((s) => at - s.at < SAID_FOR_MS);
      const repeated = said.some((s) => s.move.folder === folder && sameSpelling(s.move.from, from) && sameSpelling(s.move.to, to));
      const move: PathMove = { from, to, folder, again: opts?.again === true || repeated };
      if (!repeated && !sameSpelling(from, to)) said.push({ move, at });
      const run = async (): Promise<readonly string[]> => {
        if (sameSpelling(from, to)) return [];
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
