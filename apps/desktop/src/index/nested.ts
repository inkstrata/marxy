// Folders held one inside the other: with no repository, `/notes` and `/notes/work` are each the root of a file opened
// in them. Each stays a root of its own and keeps every file under it, so that letting go of either loses none of the
// other's. What both hold is published once, under the nearer of the two, whichever was opened first; and what one of
// them has listed is lent to the other, so the folder they share is not walked again.
import type { IndexEntry } from '@marxy/core';
import { fileKey } from '@marxy/core';
import { dirname, isUnderRoot, normalizePath, pathUnder, type IgnoreRule } from '@marxy/core/src/index-model/index.ts';
import type { IndexLoadShell } from './walk.ts';

type Listing = Awaited<ReturnType<IndexLoadShell['readDir']>>;

/** What a root's walk listed and what it left out, kept with the root and as fresh as its entries. */
export interface Walked {
  /** The text of each ignore file it went by, by its path. */
  readonly texts: ReadonlyMap<string, string>;
  /** The folders those files and the deny globs left out, outermost only. */
  readonly ignored: readonly string[];
  /** The folders in which they left out a file; a watch event adds to it. */
  readonly ignoredIn: Set<string>;
  /** Nothing was left out for the folder's size, or because the system guards it. */
  readonly whole: boolean;
}

/** A root that may lend what it listed. */
export interface Lender {
  readonly root: string;
  readonly entries: readonly IndexEntry[];
  readonly walked: Walked;
}

/** What a walk takes from other roots, as `readDir` and the reads would have given it. */
export interface Lent {
  readonly listing: ReadonlyMap<string, Listing>;
  readonly texts: ReadonlyMap<string, string>;
  readonly entries: ReadonlyMap<string, IndexEntry>;
}

/** Every spelling of a root as one, with a drive's own slash (`fileKey` takes `C:` for a name). */
const rootKey = (root: string): string => normalizePath(fileKey(`${root}/`));

const keys = new WeakMap<IndexEntry, string>();
const keyOf = (entry: IndexEntry): string => {
  let key = keys.get(entry);
  if (key === undefined) keys.set(entry, (key = fileKey(entry.path)));
  return key;
};

/** `entries` without the files `nearer` holds too. */
function without(entries: readonly IndexEntry[], nearer: readonly IndexEntry[]): readonly IndexEntry[] {
  // Both name a file as the disk does, so one file found in both by its letters says that all of them are.
  const paths = new Set(nearer.map((entry) => entry.path));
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

/** Whether a deny glob is written from the top of a root, so that two roots read it differently. */
const fromTheTop = (deny: readonly IgnoreRule[]): boolean => deny.some((rule) => rule.anchored);

/**
 * Whether a walk of `inner` itself would list no more than `outer` did: nothing under it was left out, or nothing that
 * its own ignore files would not leave out as well. `path` is a file known to be there, when the caller has one.
 */
function listsAllOf(outer: Lender, inner: string, deny: readonly IgnoreRule[], path: string | undefined): boolean {
  const { texts, ignored, ignoredIn } = outer.walked;
  if (ignored.some((dir) => isUnderRoot(inner, dir))) return false;
  if (!outer.entries.some((entry) => (path === undefined ? isUnderRoot(entry.path, inner) : entry.path === path))) return false;
  const leftOut = ignored.some((dir) => isUnderRoot(dir, inner)) || [...ignoredIn].some((dir) => isUnderRoot(dir, inner));
  const fromAbove = fromTheTop(deny) || [...texts.keys()].some((file) => dirname(file) !== inner && isUnderRoot(inner, dirname(file)));
  return !leftOut || !fromAbove;
}

/** Whether a walk further out would list no more under `inner` than its own did: a deny glob read from the top of `inner` left nothing out. */
const leavesNoneOut = ({ walked }: Lender, deny: readonly IgnoreRule[]): boolean => !fromTheTop(deny) || (walked.ignored.length === 0 && walked.ignoredIn.size === 0);

/**
 * What the walk of `root` need not list, because one of `lenders` has: all of it when a root around it lists all of it,
 * else each folder in it that is a root too. Undefined when there is none.
 */
export function lentTo(root: string, lenders: readonly Lender[], deny: readonly IgnoreRule[], path?: string): Lent | undefined {
  const whole = lenders.filter((l) => l.walked.whole && l.root !== root);
  const outer = whole.find((l) => isUnderRoot(root, l.root) && listsAllOf(l, root, deny, path));
  const inner = whole.filter((l) => isUnderRoot(l.root, root) && leavesNoneOut(l, deny));
  const from = outer
    ? [{ ...outer, root }]
    : inner.filter((l) => !inner.some((other) => other !== l && isUnderRoot(l.root, other.root)));
  if (from.length === 0) return undefined;
  const listing = new Map<string, Listing[number][]>();
  const texts = new Map<string, string>();
  const entries = new Map<string, IndexEntry>();
  for (const { root: top, entries: held, walked } of from) {
    listing.set(top, []);
    /** The listing of `dir`, itself in its parent's: made for each folder on the way down from `top`. */
    const folder = (dir: string): Listing[number][] => {
      const made = listing.get(dir);
      if (made) return made;
      const list: Listing[number][] = [];
      listing.set(dir, list);
      folder(dirname(dir)).push({ path: dir, isDir: true, size: 0, mtimeMs: 0 });
      return list;
    };
    for (const entry of held) {
      if (pathUnder(top, entry.path) === undefined) continue;
      entries.set(entry.path, entry);
      folder(dirname(entry.path)).push({ path: entry.path, isDir: false, size: entry.size, mtimeMs: entry.mtimeMs });
    }
    // Listed by name and as empty: the ignore rules leave them out again, and the watch is told so.
    for (const dir of walked.ignored) if (dir !== top && isUnderRoot(dir, top)) folder(dir);
    for (const [file, text] of walked.texts) if (isUnderRoot(file, top)) texts.set(normalizePath(file), text);
  }
  return { listing, texts, entries };
}
