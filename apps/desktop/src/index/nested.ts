// Folders held one inside the other: with no repository, `/notes` and `/notes/work` are each the root of a file opened
// in them. Each stays a root of its own and keeps every file under it, so that letting go of either loses none of the
// other's. What both hold is published once, under the nearer of the two, whichever was opened first.
import type { IndexEntry } from '@marxy/core';
import { fileKey, isUnderRoot, normalizePath } from '@marxy/core';

/** Every spelling of a root as one, with a drive's own slash (`fileKey` takes `C:` for a name). */
const rootKey = (root: string): string => normalizePath(fileKey(`${root}/`));

const keys = new WeakMap<IndexEntry, string>();
const keyOf = (entry: IndexEntry): string => {
  let key = keys.get(entry);
  if (key === undefined) keys.set(entry, (key = fileKey(entry.path)));
  return key;
};

const listed = new WeakMap<readonly IndexEntry[], ReadonlySet<string>>();
/** The paths of a root's entries, made once for as long as they stand. */
const pathsOf = (entries: readonly IndexEntry[]): ReadonlySet<string> => {
  let paths = listed.get(entries);
  if (paths === undefined) listed.set(entries, (paths = new Set(entries.map((entry) => entry.path))));
  return paths;
};

/** `entries` without the files `nearer` holds too. */
function without(entries: readonly IndexEntry[], nearer: readonly IndexEntry[]): readonly IndexEntry[] {
  // Both name a file as the disk does, so one file found in both by its letters says that all of them are.
  const paths = pathsOf(nearer);
  const rest = entries.filter((entry) => !paths.has(entry.path));
  if (rest.length < entries.length || nearer.length === 0 || !/^([A-Za-z]:|\/\/)/.test(nearer[0]!.path)) return rest;
  // None: the inner folder may be held in another case than the disk's, where the shell could not say which.
  const theirs = new Set(nearer.map(keyOf));
  return entries.filter((entry) => !theirs.has(keyOf(entry)));
}

/**
 * The files `roots` hold, in their order, each once: under the nearest root that lists it. A root that has not listed a
 * file yet, or leaves it out, does not hide it from one further out that has it.
 */
export function onePerFile(roots: readonly { readonly root: string; readonly entries: readonly IndexEntry[] }[]): readonly IndexEntry[] {
  const at = roots.map((r) => rootKey(r.root));
  // scale: a few roots, and once over what each holds
  return roots.flatMap(({ entries }, i) =>
    roots.filter((_, j) => at[j] !== at[i] && isUnderRoot(at[j]!, at[i]!)).reduce((rest, r) => without(rest, r.entries), entries),
  );
}
