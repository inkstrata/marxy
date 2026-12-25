// The palette index has one owner: a service keyed by repository root.
// A root's last walk is kept on disk: the next session publishes it at once, then walks to check it.
// Each root is walked once per session; every root opened so far is published to subscribers, most
// recently ensured first; a change in the open document's directory re-walks its root on the idle queue.
// Declared folders (`collection.toml`) are held with `ensureRoot` and let go with `dropRoot`; every
// root remembers when Marxy first indexed it (`baselineMs`). The reader's deny globs join the built-in
// deny list for every root held: read from collection.toml before the first walk, replaced by `setDeny`.
// A watched root stays fresh from its tree watch (`collection/watch.ts`): a batch of events is
// planned against the root (`planEvents`), each changed file is stat'ed and its head read again, and
// subscribers get the patch `{ root, upserted, removed }` rather than a rebuild.
// A home-sized root (`home-sized.ts`) is walked under a directory budget with one notice when it is hit,
// never lists the home folders macOS guards, and a recent one is served from its snapshot only.
// Roots held one inside the other each keep all they hold; a file is published once, under the nearest (`nested.ts`).
import type { IndexEntry } from '@marxy/core';
import type { OwnFolderShell } from '../app-types.ts';
import { INDEX_LIMITS } from '@marxy/core/src/contracts/index-entry.ts';
import { KINDS as KIND_NAMES } from '@marxy/core/src/contracts/kinds.ts';
import { planEvents, type FileEvent } from '@marxy/core/src/index-model/apply-events.ts';
import { entryFromCandidate, withReaderKinds, type ReaderKinds } from '@marxy/core/src/index-model/entry.ts';
import { classify } from '@marxy/core/src/index-model/kinds.ts';
import { isIgnored, type IgnoreRule } from '@marxy/core/src/index-model/ignore.ts';
import { denyRulesFor } from '@marxy/core/src/index-model/collection.ts';
import { loadCollection } from '../collection/load.ts';
import { isArchiveEntry } from '../document/entries.ts';
import { basename, dirname, isUnderRoot, joinPath, normalizePath, pathUnder } from '@marxy/core/src/index-model/paths.ts';
import { checkoutOf, gitGroupKey } from '@marxy/core/src/index-model/checkout.ts';
import type { CheckoutKey } from '../palette/fold.ts';
import { notify } from '../notices/index.ts';
import {
  INDEX_SNAPSHOT_VERSION,
  parseSnapshot,
  serializeSnapshot,
  type IndexSnapshot,
} from '@marxy/core/src/index-model/persist.ts';
import { inferHomeFromConfig } from '../theme/user-theme.ts';
import { walkPolicy, nameOf, HOME_WALK_BUDGET, type WalkPolicy } from './home-sized.ts';
import { whenIdle, type MarkShell } from '../startup/idle-work.ts';
import { textOfHead } from '../document/encoding.ts';
import { createSessionTitles, type FileVersion } from './session-titles.ts';
import { rootFor as detectRoot, walkRoot, type IndexLoadShell } from './walk.ts';
import { lentTo, onePerFile, type Lent, type Walked } from './nested.ts';
import { derivesTranscript, sameFilePath, sessionTitleOf } from '@marxy/core';
import { pushAll } from '@marxy/core/src/util/spread.ts';

/**
 * What one batch of watch events changed in one root: entries added or replaced, and the paths of
 * entries that left. `entries()` already holds the result when subscribers hear of it.
 */
export interface IndexPatch {
  readonly root: string;
  readonly upserted: readonly IndexEntry[];
  readonly removed: readonly string[];
}

/** How a watched tree is doing: its watch is open, or the shell refused it. */
export type TreeWatchState = 'live' | 'refused';

export interface IndexService {
  /** The repository root that indexes `path` (a document path); cached per directory. */
  rootFor(path: string): Promise<string>;
  /**
   * Index the root of `path`: walk it once per session and publish. `openedBytes` are the bytes
   * already on screen for `path`, so the walk does not read that file again.
   */
  ensureFor(path: string, openedBytes?: Uint8Array): Promise<void>;
  /**
   * Hold `root` itself (not its repository): serve its snapshot at once, walk it at idle, publish.
   * Idempotent. `watch` is what `collection.toml` declared (the watches start elsewhere; nothing is
   * watched here). `recent` marks a root nobody declared: if it is home-sized it is served from its
   * snapshot and not walked; declaring it later walks it.
   */
  ensureRoot(root: string, opts?: { readonly watch?: boolean; readonly recent?: boolean }): Promise<void>;
  /**
   * The reader's deny globs (`collection.toml`), for every root: the current repository, declared
   * folders and recent roots alike. Rules that differ from the last ones re-walk every root held.
   */
  setDeny(rules: readonly IgnoreRule[]): void;
  /**
   * The reader's `[[kind]]` rules and Show as choices, for every entry's reader kind as Open decides it. Entries
   * held are decided again at once; nothing is walked.
   */
  setKinds(kinds: ReaderKinds): void;
  /** Let go of `root`: a walk under way stops, its entries leave the published set, and the shell stops reading it. Its snapshot stays on disk. */
  dropRoot(root: string): void;
  /**
   * Let go of every root nothing uses: not declared, not recent, not the open document's, and with no document from
   * `inUse` under it, judged by the root that holds each document (canonical), not by its spelling. The app calls it
   * when a tab closes; `ensureFor` calls it for the root the front left.
   */
  sweep(): Promise<void>;
  /**
   * `root` is no longer declared but stays held (it is the current repository or a recent root): it
   * keeps its entries and loses the watch its declaration gave it.
   */
  undeclare(root: string): void;
  /**
   * Which repository, and which checkout of it, holds `path`, as the walks of the roots held saw
   * `.git`; undefined where no `.git` was seen above it. Two checkouts of one repository
   * (git worktrees) answer with the same `group`. App state: `IndexEntry` is unchanged.
   */
  checkoutKey(path: string): CheckoutKey | undefined;
  /** The roots held, in the order their entries are published. */
  roots(): readonly string[];
  /**
   * When Marxy first indexed `root` (epoch ms), kept in its snapshot and never moved; undefined until
   * the root's snapshot is read or its first walk is done.
   */
  baselineMs(root: string): number | undefined;
  /** Whether `root` is watched: declared with `watch` (the default), or the open document's repository. */
  isWatched(root: string): boolean;
  /** The held roots that are watched (`isWatched`), in publish order; nested ones included. */
  watchedRoots(): readonly string[];
  /** `cb` is called whenever `watchedRoots()` changes; returns the unsubscribe. */
  onWatchedRootsChange(cb: () => void): () => void;
  /**
   * The folders a tree watch of `tree` may leave out: those every watched root under it left out of its walk by an
   * ignore file or deny glob. A root not walked yet, or one that sits inside a folder, vetoes it: nothing is left out
   * that a root might still read.
   */
  ignoredFolders(tree: string): readonly string[];
  /** `cb` is called when a walk changes which folders it left out; returns the unsubscribe. */
  onIgnoredChange(cb: () => void): () => void;
  /**
   * The open document's folder changed: re-walk `root` on the idle queue, unless a live tree watch
   * covers it (its patches already keep it fresh). Calls made while a walk is pending coalesce into it.
   */
  refresh(root: string): void;
  /**
   * A batch from a tree watch. Every held root that contains a path in it is patched: one stat and,
   * for markdown, one head read per changed file, never a walk (unless an ignore file changed).
   */
  applyEvents(events: readonly FileEvent[]): void;
  /**
   * Whether `tree` is home-sized: a recursive watch on it would descend into the folders its
   * walk leaves out, so the tree watch is not opened and the tree is rescanned on summon instead.
   */
  homeSized(tree: string): Promise<boolean>;
  /** The tree watch on `tree` is open (`live`), refused by the shell (`refused`), or closed (undefined). */
  setTreeWatch(tree: string, state: TreeWatchState | undefined): void;
  /**
   * The palette was summoned: walk again, at idle, every held root under a tree whose watch was
   * refused, unless that root was walked this way less than `REVALIDATE_MIN_MS` ago.
   */
  revalidate(): void;
  /** The palette's notice line for refused watches, or undefined when every watch is open. */
  watchNotice(): string | undefined;
  /**
   * What the tree watches really are, not what was declared: `refused` when any was refused (home-sized, over the
   * shell's limit), else `live` when one is open, else `none`.
   */
  watchState(): 'live' | 'refused' | 'none';
  /** A walk (the first, a rescan or a snapshot read) is running or queued on some root. */
  indexing(): boolean;
  /** `cb` is called when `watchState()` or `indexing()` changes; returns the unsubscribe. */
  onStatusChange(cb: () => void): () => void;
  /**
   * Every indexed root's entries, the most recently ensured root first. A file is here once, whatever roots hold it: its
   * `root` is the nearest of them that lists it.
   */
  entries(): readonly IndexEntry[];
  /**
   * The title the agent's session at `path` gives itself, as last read; undefined for a session that says none or was not
   * read, and for any other file: it goes by its file's name.
   */
  sessionTitle(path: string): string | undefined;
  /**
   * A row that names `path` is on screen: a session's title is read, once per version, and kept with its entry;
   * subscribers hear when it lands. `version` is what the caller's own listing says, for a file the index does not hold.
   */
  askTitle(path: string, version?: FileVersion): void;
  /**
   * `cb` is called now and whenever `entries()` changes. A change made by a watch event comes with
   * its `patch`, so the subscriber may apply that instead of rebuilding; returns the unsubscribe.
   */
  subscribe(cb: (entries: readonly IndexEntry[], patch?: IndexPatch) => void): () => void;
  /** Resolves once every walk, patch and snapshot write queued so far is done (tests). */
  settled(): Promise<void>;
}

/**
 * A root under a refused tree is walked again on a summon no sooner than this many ms after its last
 * such walk, so a reader who opens the palette in a loop does not walk a large tree each time.
 */
export const REVALIDATE_MIN_MS = 30_000;
/** The same, for a home-sized root: its walk lists thousands of folders, so a summon asks for it less often. */
export const HOME_REVALIDATE_MIN_MS = 300_000;

/** A root's snapshot is written at most once in this many ms while watch events patch it. */
export const PATCH_PERSIST_INTERVAL_MS = 2000;

/**
 * A file read by a patch is not read again for this many ms: a file written continuously (a log, a
 * streaming agent) patches about twice a second rather than at the watch's own rate. Trailing: the
 * last write within the gap is always read.
 */
export const PATCH_GAP_MS = 500;

const HEAD_BYTES = 256 * 1024;

/** `path` is `root` or lies under it: strict and lexical (`pathUnder`), whatever the root's name looks like. */
const isUnder = isUnderRoot;

/** A shell with no folder of Marxy's own, or without `writeFileAtomic`, keeps no snapshot. */
export type IndexServiceShell = IndexLoadShell &
  MarkShell &
  OwnFolderShell & {
    /** The patch path's two narrow reads: one file's stat, and at most the head of a markdown file. */
    stat(path: string): Promise<{ path: string; size: number; mtimeMs: number; isDir: boolean } | null>;
    readHead(path: string, maxBytes: number): Promise<Uint8Array>;
    /** The end of a session, for its title (./session-titles.ts). */
    readTail(path: string, maxBytes: number): Promise<Uint8Array>;
    /** A path with every symlink and `..` resolved by the OS; a shell without it keeps the spelling it was given. */
    realPath?(path: string): Promise<string>;
    writeFileAtomic?(path: string, bytes: Uint8Array): Promise<void>;
    /** Tells the shell a folder is one the reader chose for the index, so its commands read it (`AppShell.markOpened`). */
    markOpened?(path: string, as?: 'file' | 'root' | 'indexRoot'): Promise<unknown>;
    /** The reverse of `markOpened(path, 'root')`: the shell stops answering for the folder as a root. */
    forgetRoot?(path: string): Promise<void>;
  };

/**
 * Where a root's snapshot lives. The design (11-config-and-storage.md) names `index/<sha1>.json`,
 * but `write_file_atomic` stages beside its destination and creates no directories, so the file
 * sits flat in the data directory instead.
 */
async function snapshotPath(shell: IndexServiceShell, root: string): Promise<string | undefined> {
  if (!shell.can.ownFolder || !shell.writeFileAtomic) return undefined;
  try {
    const { data } = await shell.configPaths();
    const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(root));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${data.replace(/\/$/, '')}/index-${hex}.json`;
  } catch {
    return undefined;
  }
}

/** How far below a root a checkout is looked for: a worktree beside others, or under `.claude/worktrees/<name>`. */
export const CHECKOUT_PROBE_DEPTH = 3;

/**
 * Each checkout under `root` -> its repository's key. The shell's `readDir` leaves `.git` out of every
 * listing, so `.git` is probed: in the root and in each folder, down to `CHECKOUT_PROBE_DEPTH`, that
 * holds or leads to an entry the walk kept (a folder the ignore files or the deny globs hid has no
 * entry and is never probed). A `.git` file is a worktree's, read once; `.git/HEAD` is a main
 * checkout's. Reads go through the shell the index already reads with; only the key is kept.
 */
async function checkoutTable(
  shell: IndexServiceShell,
  root: string,
  entries: readonly IndexEntry[],
): Promise<ReadonlyMap<string, string>> {
  const dirs = new Set<string>([normalizePath(root)]);
  const visited = new Set<string>();
  for (const entry of entries) {
    for (let dir = dirname(entry.path); !dirs.has(dir) && !visited.has(dir); dir = dirname(dir)) {
      visited.add(dir);
      const rel = pathUnder(root, dir);
      if (rel === undefined || rel === '') break;
      if (rel.split('/').length <= CHECKOUT_PROBE_DEPTH) dirs.add(dir);
    }
  }
  const table = new Map<string, string>();
  await Promise.all(
    [...dirs].map(async (dir) => {
      try {
        const text = new TextDecoder().decode(await shell.readFile(joinPath(dir, '.git')));
        table.set(dir, gitGroupKey(dir, text));
        return;
      } catch {
        // not a worktree's `.git` file
      }
      try {
        await shell.readFile(joinPath(dir, '.git/HEAD'));
        table.set(dir, gitGroupKey(dir, undefined));
      } catch {
        // no `.git` here
      }
    }),
  );
  return table;
}

const KINDS = new Set(['markdown', 'text', 'source', 'theme', 'binary']);
const READER_KINDS = new Set<string>(KIND_NAMES);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

/** A snapshot is a file anyone could have edited: serve an entry only if it has the shape the palette reads. */
function isEntry(e: unknown): e is IndexEntry {
  if (typeof e !== 'object' || e === null) return false;
  const v = e as Record<string, unknown>;
  return (
    isStr(v.path) &&
    isStr(v.root) &&
    isStr(v.title) &&
    isNum(v.mtimeMs) &&
    isNum(v.size) &&
    isStr(v.kind) &&
    KINDS.has(v.kind) &&
    (v.readerKind === undefined || (isStr(v.readerKind) && READER_KINDS.has(v.readerKind))) &&
    (v.lastReadMs === undefined || isNum(v.lastReadMs)) &&
    Array.isArray(v.headings) &&
    v.headings.every((h) => {
      const x = h as Record<string, unknown> | null;
      return typeof x === 'object' && x !== null && isNum(x.level) && isStr(x.text) && isNum(x.byteOffset);
    })
  );
}

async function readSnapshot(shell: IndexServiceShell, path: string, root: string): Promise<IndexSnapshot | undefined> {
  try {
    const snapshot = parseSnapshot(new TextDecoder().decode(await shell.readFile(path)));
    return snapshot && snapshot.root === root && Array.isArray(snapshot.entries) && snapshot.entries.every((e) => isEntry(e) && isUnderRoot(e.path, root))
      ? snapshot
      : undefined;
  } catch {
    return undefined;
  }
}

interface RootState {
  /** Stops this root's walk under way: the root is let go, or a newer walk replaces it. */
  abort?: AbortController;
  entries: readonly IndexEntry[];
  /** The walk under way or queued, if any; later walks chain behind it. */
  pending: Promise<void>;
  /** A refresh is queued and has not started yet. */
  queued: boolean;
  /** The snapshot served at the start of this session, until a walk replaces it. */
  snapshot?: IndexSnapshot;
  /** When Marxy first indexed this root; from its snapshot, else the end of its first walk. */
  baselineMs?: number;
  /** The root's own ignore rules as its last walk read them; undefined until a walk this session. */
  rules?: IndexWalkRules;
  /** What that walk went by and left out, for the tree watch and for a root inside or around this one (`lentTo`). */
  walked?: Walked;
  /** When that walk landed, on `now`'s clock. */
  walkedAt: number;
  /** Walks and patches queued or under way: `entries` is about to change while there is one. */
  working: number;
  /** Each directory under the root that holds a `.git` -> its repository's key; undefined until a walk this session. */
  checkouts?: ReadonlyMap<string, string>;
  /** A recent home-sized root: its snapshot is all it has, and nothing walks it. */
  snapshotOnly?: boolean;
  /** Holds the home folder: a summon rescans it at `HOME_REVALIDATE_MIN_MS`, not `REVALIDATE_MIN_MS`. */
  homeSized?: boolean;
  /** Watch events waiting for the next patch. */
  events: FileEvent[];
  /** A patch is queued on `pending` and has not started yet. */
  patchQueued: boolean;
  /** A snapshot write is waiting out `PATCH_PERSIST_INTERVAL_MS`. */
  persist?: Promise<void>;
  /** When each file was last read by a patch, for `PATCH_GAP_MS`. */
  lastRead: Map<string, number>;
  /** Files held back by `PATCH_GAP_MS`, read again when the gap ends. */
  held: Set<string>;
  /** The gap's timer is set; it resolves when the held files have been queued again. */
  holding?: Promise<void>;
}

type IndexWalkRules = Awaited<ReturnType<typeof walkRoot>>['ignoreRules'];

/**
 * `entries` without those under the reader's deny globs, by the walk's own matcher. A snapshot was
 * written under the rules of its day: nothing it holds is served past today's.
 */
function allowed(
  root: string,
  entries: readonly IndexEntry[],
  deny: readonly IgnoreRule[],
  skip: readonly string[] = [],
): readonly IndexEntry[] {
  if (deny.length === 0 && skip.length === 0) return entries;
  return entries.filter((e) => {
    const rel = pathUnder(root, e.path);
    if (rel === undefined) return false;
    // A snapshot from before the walk left a folder out may still hold files from it.
    if (skip.some((dir) => isUnderRoot(e.path, dir))) return false;
    return deny.length === 0 || !isIgnored(rel, false, deny);
  });
}

/** One string per rule set, so a second `ensureRoot` can tell whether the rules changed. */
const denyKey = (rules: readonly IgnoreRule[]): string =>
  rules.map((r) => `${r.negated ? '!' : ''}${r.anchored ? '/' : ''}${r.pattern}${r.directoryOnly ? '/' : ''}@${r.baseDir}`).join('\n');

/**
 * The shell the index reads through: `peekFile` where the shell has one, so index reads do not
 * arm the stale-write guard (`lastRead` in shell/tauri.ts) with a copy of every markdown file.
 */
export function indexShellFor<S extends IndexServiceShell & { peekFile?(path: string): Promise<Uint8Array> }>(
  shell: S,
): IndexServiceShell {
  const peek = shell.peekFile;
  return {
    ...shell,
    readFile: peek ? (path) => peek.call(shell, path) : (path) => shell.readFile(path),
  };
}

export interface IndexServiceOptions {
  /** The clock for the per-file gap; `Date.now` by default (tests pass their own). */
  readonly now?: () => number;
  /** Run `fn` after `ms`; `setTimeout` by default (tests pass their own, to step time). */
  readonly later?: (ms: number, fn: () => void) => void;
  /** Directories a home-sized root's walk may list; `HOME_WALK_BUDGET` by default (tests pass a small one). */
  readonly walkBudget?: number;
  /** Where the one notice of a stopped walk goes; the notices region by default. */
  readonly notify?: (input: { readonly kind: 'refused'; readonly text: string }) => unknown;
  /** The reader's kind rules and choices, read before the first walk unless `setKinds` came first; none by default. */
  readonly readerKinds?: () => Promise<ReaderKinds>;
  /** The paths of the documents on screen, in every pane; a root with one under it is in use. */
  readonly inUse?: () => readonly string[];
}

export function createIndexService(shell: IndexServiceShell, opts: IndexServiceOptions = {}): IndexService {
  const now = opts.now ?? Date.now;
  const later = opts.later ?? ((ms: number, fn: () => void) => void setTimeout(fn, ms));
  const say = opts.notify ?? notify;
  const walkBudget = opts.walkBudget ?? HOME_WALK_BUDGET;
  const roots = new Map<string, RootState>();
  /** Roots whose walk stopped at its budget and said so this session: one notice each. */
  const budgetSaid = new Set<string>();
  let homeRead: Promise<string | undefined> | undefined;
  let homeKnown: string | undefined;
  /** The home directory, recovered from the config directory as `~` is; undefined when it cannot be. */
  const homeDir = (): Promise<string | undefined> => {
    homeRead ??= (async () => {
      try {
        if (!shell.can.ownFolder) return undefined;
        const home = inferHomeFromConfig((await shell.configPaths()).config);
        homeKnown = home === '/' ? undefined : normalizePath(home);
        return home === '/' ? undefined : home;
      } catch {
        return undefined;
      }
    })();
    return homeRead;
  };
  /** How a notice names a root: the home folder is "Your home folder", not the reader's account name. */
  const rootName = (root: string): string => (homeKnown !== undefined && normalizePath(root) === homeKnown ? 'Your home folder' : nameOf(root));
  const treeName = (tree: string): string => (homeKnown !== undefined && normalizePath(tree) === homeKnown ? 'your home folder' : basename(tree) || tree);
  const policyFor = async (root: string): Promise<WalkPolicy> => walkPolicy(root, await homeDir(), walkBudget);
  /** Roots, most recently ensured first. */
  let order: string[] = [];
  let published: readonly IndexEntry[] = [];
  const subscribers = new Set<(entries: readonly IndexEntry[], patch?: IndexPatch) => void>();
  const watchedListeners = new Set<() => void>();
  const ignoredListeners = new Set<() => void>();
  /** Tree watches by tree root, as `collection/watch.ts` reports them. */
  const treeWatches = new Map<string, TreeWatchState>();
  const statusListeners = new Set<() => void>();
  const statusChanged = () => {
    for (const cb of statusListeners) cb();
  };
  let busy = 0;
  /** Counts `work` as indexing while it runs. */
  const track = <T>(work: Promise<T>): Promise<T> => {
    busy++;
    if (busy === 1) statusChanged();
    return work.finally(() => {
      busy--;
      if (busy > 0) return;
      statusChanged();
      // What was asked for before the index could say its version is asked again.
      const waited = [...waiting];
      waiting.clear();
      for (const path of waited) askTitle(path);
    });
  };
  const watchState = (): 'live' | 'refused' | 'none' => {
    const states = [...treeWatches.values()];
    return states.includes('refused') ? 'refused' : states.includes('live') ? 'live' : 'none';
  };
  /** When each root was last walked by `revalidate`, on `now`'s clock. */
  const revalidatedAt = new Map<string, number>();
  let watchedKey = '';
  const rootCache = new Map<string, Promise<string>>();
  /** Roots a declaration or the recent list asked for: held until dropped, whatever the panes show. */
  const pinned = new Set<string>();
  /** `watch` as `collection.toml` declared it, per declared root; a recent root has none. */
  const declaredWatch = new Map<string, boolean>();
  /** The open document's repository root: the last root `ensureFor` held. */
  let currentRoot: string | undefined;
  let ensureCalls = 0;
  /** The reader's deny globs; undefined until collection.toml is read or `setDeny` sets them. */
  let globalDeny: readonly IgnoreRule[] | undefined;
  let denyRead: Promise<readonly IgnoreRule[]> | undefined;
  /**
   * The deny rules a walk uses. The first walk reads collection.toml for them (a small file, read
   * after first text: no walk runs before it), silently: the collection's own load gives the notice.
   */
  const denyRules = (): Promise<readonly IgnoreRule[]> => {
    if (globalDeny !== undefined) return Promise.resolve(globalDeny);
    denyRead ??= loadCollection(shell, { notify: () => {} })
      .then(({ collection }) => denyRulesFor(collection.denyGlobs))
      .catch(() => [] as IgnoreRule[])
      .then((rules) => (globalDeny ??= rules));
    return denyRead;
  };

  /** The reader's kind rules and choices; undefined until read for the first walk or set by `setKinds`. */
  let kinds: ReaderKinds | undefined;
  let kindsRead: Promise<ReaderKinds> | undefined;
  const readerKinds = (): Promise<ReaderKinds> => {
    if (kinds !== undefined) return Promise.resolve(kinds);
    kindsRead ??= (opts.readerKinds?.() ?? Promise.resolve({}))
      .catch(() => ({}))
      .then((read) => (kinds ??= read));
    return kindsRead;
  };
  const anyKinds = (k: ReaderKinds): boolean => (k.rules?.length ?? 0) > 0 || Object.keys(k.choices?.kinds ?? {}).length > 0;

  /** The sessions among `published`, by path; made when one is first asked about. */
  let sessions: Map<string, IndexEntry> | undefined;
  const sessionAt = (path: string): IndexEntry | undefined => {
    if (!sessions) {
      sessions = new Map();
      for (const entry of published) if (derivesTranscript(entry.path) && !sessions.has(entry.path)) sessions.set(entry.path, entry);
    }
    return sessions.get(path);
  };
  /** Titles asked for before any walk could say which version the file is: asked again when the index is done. */
  const waiting = new Set<string>();
  /** The version of a file no root holds, asked of with none (a tab on a file git ignores): read again when it changes. */
  let unlisted: FileVersion = { mtimeMs: 0, size: 0 };
  const titles = createSessionTitles(shell, (paths, renamed) => {
    let told = false;
    for (const root of order) {
      const state = roots.get(root);
      if (!state || ![...paths].some((path) => isUnder(path, root))) continue;
      const upserted: IndexEntry[] = [];
      const next = state.entries.map((entry) => {
        const now = paths.has(entry.path) ? titles.titled(entry) : entry;
        if (now !== entry) upserted.push(now);
        return now;
      });
      if (upserted.length === 0) continue;
      state.entries = next;
      publish({ root, upserted, removed: [] });
      told = true;
      persistSoon(root, state);
    }
    // A file no root holds, or one listed as an older version: whoever shows its name still hears.
    if (renamed && !told) publish({ root: '', upserted: [], removed: [] });
  });
  const sessionTitle = (path: string): string | undefined => {
    if (!derivesTranscript(path)) return undefined;
    const entry = sessionAt(path);
    return (entry && sessionTitleOf(entry)) ?? titles.of(path);
  };
  const askTitle = (path: string, version?: FileVersion): void => {
    if (!derivesTranscript(path) || isArchiveEntry(path)) return;
    const entry = sessionAt(path);
    if (entry && sessionTitleOf(entry) !== undefined) titles.learn(entry);
    else if (entry ?? version) titles.ask(path, (entry ?? version)!);
    else if (busy > 0 || order.length === 0) waiting.add(path);
    else if (!titles.shown(path)) titles.ask(path, unlisted);
  };

  const publish = (patch?: IndexPatch) => {
    published = onePerFile(order.map((root) => ({ root, entries: roots.get(root)?.entries ?? [] })));
    sessions = undefined;
    for (const cb of subscribers) cb(published, patch);
  };

  const isWatched = (root: string) => root === currentRoot || declaredWatch.get(root) === true;
  const watchedRoots = () => order.filter((root) => roots.has(root) && isWatched(root));
  const ignoredFolders = (tree: string): readonly string[] => {
    const held = order
      .filter((root) => roots.has(root))
      .filter((root) => isUnder(root, tree))
      .map((root) => ({ root, ignored: roots.get(root)?.walked?.ignored }));
    const candidates = new Set<string>();
    for (const { ignored } of held) for (const dir of ignored ?? []) if (isUnder(dir, tree) && dir !== tree) candidates.add(dir);
    const usable = [...candidates].filter((dir) =>
      held.every(({ root, ignored }) => {
        // A root inside the folder would go blind; a root that is the folder itself likewise.
        if (isUnder(root, dir)) return false;
        // A root holding the folder must have left it (or a folder around it) out itself.
        if (isUnder(dir, root)) return ignored !== undefined && ignored.some((d) => isUnder(dir, d));
        return true;
      }),
    );
    return usable.filter((dir) => !usable.some((other) => other !== dir && isUnder(dir, other))).sort();
  };
  /** Tell the watch lifecycle when the watched set changed; cheap enough to call after any change. */
  const watchedChanged = () => {
    const key = watchedRoots().join('\n');
    if (key === watchedKey) return;
    watchedKey = key;
    for (const cb of watchedListeners) cb();
  };
  /** A live tree watch reports every change under `root`. */
  const coveredByLiveWatch = (root: string) =>
    [...treeWatches].some(([tree, state]) => state === 'live' && isUnder(root, tree));

  /** Counts `work` against `state` while it is queued or runs. */
  const working = <T>(state: RootState, work: Promise<T>): Promise<T> => {
    state.working++;
    return work.finally(() => void state.working--);
  };

  /**
   * What the first walk of `root` need not list: asked as the root is held, before the tree watches change hands. A root
   * lends while a live watch keeps it as the disk is. To a root that will not be watched it lends for a while after its
   * walk too: neither would hear of a change since.
   */
  const lent = (root: string, path?: string): Lent | undefined => {
    const fresh = (from: string, at: number): boolean => coveredByLiveWatch(from) || (!isWatched(root) && now() - at < REVALIDATE_MIN_MS);
    const lenders = order.flatMap((from) => {
      const state = roots.get(from);
      if (from === root || !state?.walked || state.working > 0 || state.held.size > 0 || !fresh(from, state.walkedAt)) return [];
      return { root: from, entries: state.entries, walked: state.walked };
    });
    return lentTo(root, lenders, globalDeny ?? [], path === undefined ? undefined : normalizePath(path));
  };

  /** Resolves true when the walk published, false when it failed (the root keeps what it had). */
  const walk = async (root: string, state: RootState, openedPath?: string, openedBytes?: Uint8Array, given?: Lent): Promise<boolean> => {
    state.abort?.abort();
    const abort = (state.abort = new AbortController());
    try {
      const previous: IndexSnapshot | undefined =
        state.snapshot ??
        (state.entries.length > 0
          ? { version: INDEX_SNAPSHOT_VERSION, root, generatedAtMs: Date.now(), entries: state.entries }
          : undefined);
      for (const entry of previous?.entries ?? []) titles.remember(entry);
      const deny = await denyRules();
      const policy = await policyFor(root);
      const readKinds = await readerKinds();
      const { entries: walked, notice, calls, ignoreRules, ignoreTexts, stoppedAt, skipped, ignoredDirs, ignoredIn } = await walkRoot(shell, root, openedPath, openedBytes, previous, deny, {
        budget: policy.budget,
        skip: policy.skip,
        signal: abort.signal,
        lent: given,
      }, readKinds);
      // A title read while the walk went on is not in what the walk began from.
      const entries = walked.map((entry) => titles.titled(entry));
      const unchanged =
        state.snapshot !== undefined &&
        state.snapshot.baselineMs !== undefined &&
        JSON.stringify(state.snapshot.entries) === JSON.stringify(entries);
      // A root's first walk sets its baseline. A snapshot from before baselines were kept is the
      // nearest record of when Marxy first saw the root, so its time stands in.
      state.baselineMs ??= state.snapshot?.generatedAtMs ?? Date.now();
      if (roots.get(root) !== state) return true;
      state.entries = entries;
      state.rules = ignoreRules;
      state.walkedAt = now();
      const ignoredBefore = state.walked?.ignored.join('\n');
      state.walked = {
        texts: ignoreTexts,
        ignored: ignoredDirs ?? [],
        ignoredIn: new Set(ignoredIn),
        whole: notice === undefined && stoppedAt === undefined && (skipped?.length ?? 0) === 0,
      };
      if (ignoredBefore !== state.walked.ignored.join('\n')) for (const cb of ignoredListeners) cb();
      publish();
      if (notice) {
        notify({
          kind: 'refused',
          text: `Index limited to the ${notice.limit.toLocaleString()} most recently changed files (${notice.omitted.toLocaleString()} omitted).`,
        });
      }
      if ((stoppedAt !== undefined || (skipped?.length ?? 0) > 0) && !budgetSaid.has(root)) {
        budgetSaid.add(root);
        const parts: string[] = [];
        if (skipped && skipped.length > 0) {
          const names = skipped.map(basename).sort();
          const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
          parts.push(`${rootName(root)} does not include ${list}, which macOS protects. To include one, add that folder itself (for example ~/Documents).`);
        }
        if (stoppedAt !== undefined) {
          parts.push(`${parts.length > 0 ? 'It is' : `${rootName(root)} is`} too large to index in full: Marxy listed its first ${stoppedAt.toLocaleString()} folders. Add a smaller folder to see the rest.`);
        }
        say({ kind: 'refused', text: parts.join(' ') });
      }
      await shell.mark('index_loaded', Date.now(), `entries=${entries.length} root=${root} source=walk calls=${calls}`);
      const checkouts = await checkoutTable(shell, root, entries);
      if (roots.get(root) === state) state.checkouts = checkouts;
      if (!unchanged) await writeSnapshot(root, entries, notice, state.baselineMs);
      state.snapshot = undefined;
      return true;
    } catch (e) {
      // A walk stopped on purpose (the root is let go, or a newer walk replaced it) is not a failure to report.
      if (abort.signal.aborted) return true;
      console.warn(`marxy: index walk of ${root} failed: ${String(e)}`);
      return false;
    }
  };

  const writeSnapshot = async (
    root: string,
    entries: readonly IndexEntry[],
    notice: IndexSnapshot['notice'],
    baselineMs: number | undefined,
  ) => {
    const path = await snapshotPath(shell, root);
    if (!path) return;
    try {
      const snapshot: IndexSnapshot = { version: INDEX_SNAPSHOT_VERSION, root, generatedAtMs: Date.now(), entries, notice, baselineMs };
      await shell.writeFileAtomic!(path, new TextEncoder().encode(serializeSnapshot(snapshot)));
    } catch (e) {
      console.warn(`marxy: could not keep the index of ${root}: ${String(e)}`);
    }
  };

  /**
   * Every root is keyed by its canonical path: the shell lists and watches canonical paths, so a root kept under a
   * symlink's spelling would index nothing, never match a watch event, and appear twice beside its real path. `spelled`
   * remembers which spelling the reader used, so `dropRoot(link)` still finds the root `ensureRoot(link)` made.
   */
  const spelled = new Map<string, string>();
  const canonical = async (root: string, fresh = false): Promise<string> => {
    const known = spelled.get(root);
    if (known !== undefined && !fresh) return known;
    let real = normalizePath(root);
    try {
      if (shell.realPath) real = normalizePath(await shell.realPath(root));
    } catch {
      // A root the shell cannot resolve (it is gone, or unreadable) keeps the spelling it was given.
    }
    // One folder is one root, whatever case or slashes it was asked for in: the spelling it is held under stands.
    real = [...roots.keys()].find((held) => sameFilePath(held, real)) ?? real;
    spelled.set(root, real);
    return real;
  };
  const keyOf = (root: string): string => spelled.get(root) ?? normalizePath(root);

  const rootFor = (path: string): Promise<string> => {
    const key = dirname(normalizePath(path));
    // An archive's entry is held in memory: its folder is no place on disk, and is never named to the shell.
    if (isArchiveEntry(path)) return Promise.resolve(key);
    let cached = rootCache.get(key);
    if (!cached) {
      cached = detectRoot(shell, path).then(canonical).catch(() => {
        rootCache.delete(key);
        return key;
      });
      rootCache.set(key, cached);
    }
    return cached;
  };

  /**
   * Start holding `root`: its snapshot first, then a walk (at idle when `idle`). A first walk that
   * fails forgets the root, so the next ensure walks it again rather than keeping it empty for the
   * session. A failed refresh keeps the entries the root already had.
   */
  const hold = (root: string, idle: boolean, path?: string, openedBytes?: Uint8Array, recent = false): RootState => {
    const state: RootState = { entries: [], pending: Promise.resolve(), queued: false, events: [], patchQueued: false, lastRead: new Map(), held: new Set(), walkedAt: 0, working: 0 };
    roots.set(root, state);
    const given = lent(root, path);
    state.pending = track(working(state, (async () => {
      // A root the index holds is one the reader chose (the open document's repository, a declared or recent folder):
      // the shell reads in it only once told. What the walk reads is never thereby opened.
      await shell.markOpened?.(root, 'indexRoot').catch(() => undefined);
      // The last session's index, published before the walk lists anything, less what today's deny
      // globs cover (the reader may have added one while Marxy was closed).
      const file = await snapshotPath(shell, root);
      const snapshot = file ? await readSnapshot(shell, file, root) : undefined;
      const policy = await policyFor(root);
      const deny = snapshot ? await denyRules() : [];
      const snapshotKinds = snapshot ? await readerKinds() : {};
      state.snapshotOnly = recent && policy.snapshotOnlyWhenRecent;
      state.homeSized = policy.skip.length > 0;
      if (snapshot && roots.get(root) === state) {
        state.snapshot = snapshot;
        state.baselineMs = snapshot.baselineMs;
        const kept = allowed(root, snapshot.entries, deny, policy.skip);
        // A snapshot holds the kinds decided when it was written; the reader's rules may have changed since.
        state.entries = anyKinds(snapshotKinds) ? withReaderKinds(kept, snapshotKinds) : kept;
        publish();
        await shell.mark('index_loaded', Date.now(), `entries=${state.entries.length} root=${root} source=snapshot`);
      }
      if (roots.get(root) !== state) return;
      if (state.snapshotOnly) return;
      const ok = idle ? await whenIdle(() => walk(root, state, undefined, undefined, given)) : await walk(root, state, path, openedBytes, given);
      if (ok || roots.get(root) !== state) return;
      roots.delete(root);
      order = order.filter((r) => r !== root);
      if (snapshot) publish();
      watchedChanged();
    })()));
    return state;
  };

  /** Re-walk `root` on the idle queue; calls made while one is pending coalesce into it. */
  const rewalk = (root: string): void => {
    const state = roots.get(root);
    if (!state || state.queued || state.snapshotOnly) return;
    state.queued = true;
    state.pending = track(
      working(
        state,
        state.pending.then(() =>
          whenIdle(async () => {
            state.queued = false;
            await walk(root, state);
          }),
        ),
      ),
    );
  };

  /**
   * Stat each path and read a markdown file's head: one `stat` per path and at most `HEAD_BYTES` of
   * a markdown file (and the end of a session a row has shown), never a folder listing and never the whole file. The shell's `stat` omits
   * a symlink as `readDir` does, so nothing outside a root is reached through a link. A path that is
   * gone, a symlink, or now a folder maps to null.
   */
  const reread = async (root: string, paths: readonly string[]): Promise<Map<string, IndexEntry | null>> => {
    const out = new Map<string, IndexEntry | null>();
    await Promise.all(
      paths.map(async (path) => {
        const rel = pathUnder(root, path);
        // planEvents only names paths strictly under the root; this is the second lock.
        if (rel === undefined || rel === '') {
          out.set(path, null);
          return;
        }
        let stat: Awaited<ReturnType<IndexServiceShell['stat']>> = null;
        try {
          stat = await shell.stat(path);
        } catch {
          // Unstatable now: as good as gone.
        }
        if (!stat || stat.isDir) {
          out.set(path, null);
          return;
        }
        let bytes: Uint8Array | undefined;
        if (classify(rel) === 'markdown') {
          try {
            const head = await shell.readHead(path, HEAD_BYTES);
            bytes = textOfHead(path, head, head.length < stat.size);
          } catch {
            // Unreadable now: listed by name, as the walk lists it.
          }
        } else if (titles.shown(path)) await titles.read(path, stat);
        out.set(path, titles.titled(entryFromCandidate(root, { path, relativePath: rel, mtimeMs: stat.mtimeMs, size: stat.size, bytes }, kinds ?? {})));
      }),
    );
    return out;
  };

  /** Write `root`'s snapshot once the interval is out; every patch meanwhile rides on that write. */
  const persistSoon = (root: string, state: RootState) => {
    if (state.persist) return;
    state.persist = new Promise<void>((resolve) => later(PATCH_PERSIST_INTERVAL_MS, resolve)).then(async () => {
      state.persist = undefined;
      if (roots.get(root) !== state) return;
      await writeSnapshot(root, state.entries, undefined, state.baselineMs);
    });
  };

  /** Apply the events queued for `root`: plan, stat and read what changed, patch, publish the patch. */
  const patch = async (root: string, state: RootState) => {
    state.patchQueued = false;
    const events = state.events;
    state.events = [];
    if (roots.get(root) !== state || events.length === 0) return;
    // No walk this session has read the root's ignore files: nothing to judge an event by.
    if (state.rules === undefined) {
      rewalk(root);
      return;
    }
    const deny = await denyRules();
    const known = new Set(state.entries.map((e) => e.path));
    const planned = planEvents(known, events, root, state.rules, deny);
    // A file told of and not taken up is one more the rules leave out: a root inside may not leave it out itself.
    const taken = new Set(planned.reread);
    for (const e of events) if (e.kind !== 'removed' && !taken.has(normalizePath(e.to ?? e.path))) state.walked?.ignoredIn.add(dirname(e.to ?? e.path));
    if (planned.revalidate) {
      rewalk(root);
      return;
    }
    // A folder the walk leaves out is left out here too, whoever's watch reported the event.
    const { skip } = await policyFor(root);
    const plan =
      skip.length === 0
        ? planned
        : {
            ...planned,
            reread: planned.reread.filter((p) => !skip.some((dir) => isUnderRoot(p, dir))),
            remove: planned.remove.filter((p) => !skip.some((dir) => isUnderRoot(p, dir))),
          };
    // A file read less than PATCH_GAP_MS ago waits for the end of its gap; removals never wait.
    const t = now();
    for (const [path, at] of state.lastRead) if (t - at >= PATCH_GAP_MS) state.lastRead.delete(path);
    const due: string[] = [];
    let wait = 0;
    for (const path of plan.reread) {
      const at = state.lastRead.get(path);
      if (at === undefined) due.push(path);
      else {
        state.held.add(path);
        wait = Math.max(wait, at + PATCH_GAP_MS - t);
      }
    }
    if (state.held.size > 0 && !state.holding) {
      state.holding = new Promise<void>((resolve) =>
        later(wait, () => {
          state.holding = undefined;
          const paths = [...state.held];
          state.held.clear();
          for (const path of paths) state.lastRead.delete(path);
          if (roots.get(root) === state) applyEvents(paths.map((path) => ({ kind: 'modified' as const, path })));
          resolve();
        }),
      );
    }
    for (const path of due) state.lastRead.set(path, t);
    if (due.length === 0 && plan.remove.length === 0) return;
    const read = await reread(root, due);
    if (roots.get(root) !== state) return;
    const removed = new Set(plan.remove);
    const upserted = new Map<string, IndexEntry>();
    for (const path of due) {
      const entry = read.get(path);
      if (entry) upserted.set(path, entry);
      else if (known.has(path)) removed.add(path);
    }
    if (upserted.size === 0 && removed.size === 0) return;
    // Past the root's ceiling only a walk can choose which files to keep (newest first).
    let added = 0;
    for (const path of upserted.keys()) if (!known.has(path)) added++;
    if (state.entries.length - removed.size + added > INDEX_LIMITS.entriesPerRoot) {
      rewalk(root);
      return;
    }
    const next: IndexEntry[] = [];
    const fresh = new Map(upserted);
    for (const entry of state.entries) {
      if (removed.has(entry.path)) continue;
      const replaced = fresh.get(entry.path);
      next.push(replaced ?? entry);
      fresh.delete(entry.path);
    }
    pushAll(next, fresh.values());
    state.entries = next;
    publish({ root, upserted: [...upserted.values()], removed: [...removed] });
    persistSoon(root, state);
  };

  /** Lets go of `root`: its walk stops, its entries leave the published set, and the shell no longer reads it. */
  const release = (root: string): void => {
    pinned.delete(root);
    rootCache.clear();
    declaredWatch.delete(root);
    revalidatedAt.delete(root);
    const state = roots.get(root);
    state?.abort?.abort();
    if (roots.delete(root)) {
      order = order.filter((r) => r !== root);
      void shell.forgetRoot?.(root).catch(() => undefined);
      publish();
    }
    watchedChanged();
  };

  /** Releases the roots nothing uses, or only `only` when given. */
  const sweep = async (only?: string): Promise<void> => {
    // Without a view of the panes nothing can be called unused.
    const inUse = opts.inUse;
    if (!inUse) return;
    // By the root that holds each document: a path spelled through a link or in another case is still under its root.
    const seen = new Map<string, string>();
    const resolve = async (): Promise<void> => {
      for (const p of inUse().filter((q) => !isArchiveEntry(q))) if (!seen.has(p)) seen.set(p, await rootFor(p));
    };
    // Twice: a tab that opened while the first pass awaited is counted too.
    await resolve();
    await resolve();
    const shown = new Set(inUse().flatMap((p) => seen.get(p) ?? []));
    for (const root of only === undefined ? [...order] : [only]) {
      if (root === currentRoot || pinned.has(root) || !roots.has(root)) continue;
      if (shown.has(root)) continue;
      release(root);
    }
  };

  const applyEvents = (events: readonly FileEvent[]) => {
    for (const { path } of events) if (titles.shown(path) && !sessionAt(path)) titles.ask(path, (unlisted = { mtimeMs: unlisted.mtimeMs + 1, size: 0 }));
    for (const root of order) {
      const state = roots.get(root);
      if (!state) continue;
      const mine = events.filter((e) => isUnder(e.path, root) || (e.to !== undefined && isUnder(e.to, root)));
      if (mine.length === 0) continue;
      pushAll(state.events, mine);
      if (state.patchQueued) continue;
      state.patchQueued = true;
      state.pending = working(state, state.pending.then(() => patch(root, state)));
    }
  };

  const watchNotice = (): string | undefined => {
    const refused = [...treeWatches].filter(([, state]) => state === 'refused').map(([tree]) => tree);
    if (refused.length === 0) return undefined;
    return refused.map((tree) => `Not watching ${treeName(tree)}; rescanned when you open the palette.`).join(' ');
  };

  return {
    rootFor,
    async ensureFor(path, openedBytes) {
      if (isArchiveEntry(path)) return;
      const call = ++ensureCalls;
      const root = await rootFor(path);
      // A later open is the document now: a call it overtook still holds its root, but does not take the front.
      const latest = call === ensureCalls;
      const left = currentRoot;
      if (latest) currentRoot = root;
      const moved = latest && order[0] !== root;
      if (latest) order = [root, ...order.filter((r) => r !== root)];
      else if (!order.includes(root)) order = [...order, root];
      // Only the root the front just left is weighed: a document still opening is not yet in any pane.
      if (latest && left !== undefined && left !== root) void sweep(left).catch(() => undefined);
      const existing = roots.get(root);
      if (existing) {
        // The reader opened a document here: whatever held it as a recent root, it is walked now.
        if (existing.snapshotOnly) {
          existing.snapshotOnly = false;
          rewalk(root);
        }
        watchedChanged();
        if (moved) publish();
        await existing.pending;
        return;
      }
      const state = hold(root, false, path, openedBytes);
      watchedChanged();
      await state.pending;
    },
    async ensureRoot(spelling, opts) {
      // Told by the reader's spelling first: the canonical path is asked of the shell, which answers only inside scope.
      await shell.markOpened?.(spelling, 'indexRoot').catch(() => undefined);
      const root = await canonical(spelling, true);
      pinned.add(root);
      if (opts?.watch !== undefined) declaredWatch.set(root, opts.watch);
      const existing = roots.get(root);
      if (existing) {
        // Declared after being held as a recent root: the reader asked for it, so it is walked now.
        if (existing.snapshotOnly && !opts?.recent) {
          existing.snapshotOnly = false;
          rewalk(root);
        }
        watchedChanged();
        await existing.pending;
        return;
      }
      order = [...order, root];
      const state = hold(root, true, undefined, undefined, opts?.recent === true);
      watchedChanged();
      await state.pending;
    },
    setKinds(next) {
      kinds = next;
      for (const root of order) {
        const state = roots.get(root);
        if (state) state.entries = withReaderKinds(state.entries, next);
      }
      publish();
    },
    setDeny(rules) {
      const changed = denyKey(rules) !== denyKey(globalDeny ?? []);
      globalDeny = rules;
      if (!changed) return;
      // Hide what the new rules cover at once; the re-walks bring back what they no longer cover.
      for (const root of order) {
        const state = roots.get(root);
        if (state) state.entries = allowed(root, state.entries, rules);
      }
      publish();
      for (const root of order) rewalk(root);
    },
    dropRoot(spelling) {
      release(keyOf(spelling));
      spelled.delete(spelling);
    },
    sweep: () => sweep(),
    undeclare(spelling) {
      const root = keyOf(spelling);
      rootCache.clear();
      declaredWatch.delete(root);
      watchedChanged();
    },
    checkoutKey(path) {
      for (const root of order) {
        const table = roots.get(root)?.checkouts;
        if (table === undefined || table.size === 0 || pathUnder(root, path) === undefined) continue;
        const checkout = checkoutOf(path, root, (dir) => table.has(dir));
        const group = table.get(checkout);
        const rel = pathUnder(checkout, path);
        if (group !== undefined && rel !== undefined && rel !== '') return { group, rel, checkout };
      }
      return undefined;
    },
    roots: () => order,
    baselineMs: (root) => roots.get(keyOf(root))?.baselineMs,
    isWatched: (root) => isWatched(keyOf(root)),
    watchedRoots,
    ignoredFolders,
    onIgnoredChange(cb) {
      ignoredListeners.add(cb);
      return () => {
        ignoredListeners.delete(cb);
      };
    },
    onWatchedRootsChange(cb) {
      watchedListeners.add(cb);
      return () => {
        watchedListeners.delete(cb);
      };
    },
    refresh(spelling) {
      const root = keyOf(spelling);
      if (coveredByLiveWatch(root)) return;
      rewalk(root);
    },
    applyEvents,
    setTreeWatch(tree, state) {
      const before = watchNotice();
      const was = watchState();
      if (state === undefined) treeWatches.delete(tree);
      else treeWatches.set(tree, state);
      if (watchState() !== was) statusChanged();
      // The notice line changed: subscribers hear of it with an empty patch, which rebuilds nothing.
      if (watchNotice() !== before) publish({ root: tree, upserted: [], removed: [] });
    },
    revalidate() {
      const refused = [...treeWatches].filter(([, state]) => state === 'refused').map(([tree]) => tree);
      if (refused.length === 0) return;
      const t = now();
      for (const root of order) {
        if (!refused.some((tree) => isUnder(root, tree))) continue;
        const last = revalidatedAt.get(root);
        if (last !== undefined && t - last < (roots.get(root)?.homeSized ? HOME_REVALIDATE_MIN_MS : REVALIDATE_MIN_MS)) continue;
        revalidatedAt.set(root, t);
        rewalk(root);
      }
    },
    watchNotice,
    watchState,
    indexing: () => busy > 0,
    onStatusChange(cb) {
      statusListeners.add(cb);
      return () => {
        statusListeners.delete(cb);
      };
    },
    async homeSized(tree) {
      // Only a root that holds the home folder skips anything; a declared ~/Documents or a volume is
      // budgeted but watched, as before.
      const policy = await policyFor(tree);
      return policy.skip.length > 0;
    },
    entries: () => published,
    sessionTitle,
    askTitle,
    subscribe(cb) {
      subscribers.add(cb);
      cb(published);
      return () => {
        subscribers.delete(cb);
      };
    },
    async settled() {
      for (;;) {
        const reads = () => titles.pending() ?? [];
        const all = () => [reads(), ...[...roots.values()].flatMap((s) => [s.pending, ...(s.persist ? [s.persist] : []), ...(s.holding ? [s.holding] : [])])].flat();
        const waits = all();
        await Promise.all(waits);
        const again = all();
        if (again.length === waits.length && again.every((p, i) => p === waits[i])) return;
      }
    },
  };
}
