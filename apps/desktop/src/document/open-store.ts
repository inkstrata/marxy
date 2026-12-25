// The open document's store and its place in the window: tearing it down, letting it go, and a warm store's return.
// Part of `createOpenPath` (open.ts): its state is the one object in open-state.ts, read at call time.
import { lookForStore } from './encoding.ts';
import { type DocumentStore } from './store.ts';
import type { OpenCtx } from './open-state.ts';
import { type FileStamp } from './open-state.ts';

/**
 * The file's size and times when its store was kept warm. A return compares them with the file's now: a change whose
 * watch event has not arrived yet (the safety poll runs every two seconds, and is all a network or synced folder may
 * get) is read on return, not shown stale until the event.
 */
const keptStat = new WeakMap<DocumentStore, Promise<FileStamp | null>>();

export function createStores(c: OpenCtx) {
  const { shell, view, deps } = c;
  const s = c.state;

  /**
   * Everything one open document started: the view's page (its typesetter, resize observer, pending grid
   * pass and Source editor), the watch and the store. Run before the next document replaces it.
   */
  function teardownDocument(keepSourceShowing = false, keep = false): void {
    view.clear(keepSourceShowing);
    s.viewing = null;
    s.settled = null;
    s.settledWatch = null;
    s.viewerWatch?.close();
    s.viewerWatch = null;
    // The store goes with its page: a transition still queued on it is refused, not applied elsewhere.
    // Its watch closes with it (document/live-reload.ts). One another pane still shows stays open, and
    // only this open path's watch on it closes.
    if (s.current) release(s.current, keep);
    s.current = null;
  }

  /**
   * This open path lets `store` go. The last holder closes it, and its watch with it; a store another pane
   * still shows stays open, and so does its watch: it reloads that pane's page too. `keep`: the reader only
   * moved to another tab, so the registry may leave the store warm (clean, with its history) for the way back.
   */
  function release(store: DocumentStore, keep = false): void {
    if (!deps.stores) return store.close();
    // The store's watch is the window's: it closes with the store, when its last view lets go.
    deps.stores.release(store, { keep });
    if (keep && deps.stores.warm().includes(store)) keptStat.set(store, statOf(store.snapshot().path));
  }

  /**
   * Whether the document on screen holds typing the open that is landing was never asked about: a key pressed in Source,
   * or an edit applied to the store, since the open began or since the reader last answered for it. What was unsaved then
   * was answered (the ask over unsaved edits, the reader's discard, or the answer to typing during an earlier read), and a
   * clean reload is no edit. For a page that follows its file to a new name, typing already saved counts too: the save went to
   * the old one, and the page must not go to a file without it.
   */
  function typedSinceAsked(): boolean {
    const base = s.typedBase;
    const open = s.current;
    if (!base || !open || open !== base.store) return false;
    const snap = open.snapshot();
    if (snap.dirty && snap.version !== base.version) return true;
    if (!s.keepLeaving && open.writes() !== base.writes) return true;
    return c.viewsOf(open).some((v) => {
      if (!v.sourceHasUnfoldedEdits()) return false;
      const was = base.views.get(v);
      // Unfolded now and not then, or unfolded text that has changed since: Source text typed after the answer.
      return !was || !was.unfolded || was.doc !== v.sourceDoc();
    });
  }

  /** The file's size and times, or null. A shell without `stat` (a stand-in) gives null, and a return then reads the file. */
  const statOf = (path: string): Promise<FileStamp | null> => {
    // Called at once, not a turn later: the stamp of a read is taken before the read is asked for.
    try {
      return Promise.resolve(shell.stat(path)).catch(() => null);
    } catch {
      return Promise.resolve(null);
    }
  };

  /** Whether `file` may differ from what its warm store holds: its size or times moved since the store was kept, or are unknown. */
  async function movedOnDisk(store: DocumentStore, file: string): Promise<boolean> {
    const before = await keptStat.get(store);
    keptStat.delete(store);
    const now = before ? await statOf(file) : null;
    return !before || !now || now.size !== before.size || now.mtimeMs !== before.mtimeMs || now.createdMs !== before.createdMs;
  }

  /**
   * A warm store's file is read now and handed to the store's own reload, as a watch event would: unchanged bytes change
   * nothing, others re-parse only what they touch. A file gone or unreadable discards the store and fails the open, as a
   * cold open of it would.
   */
  async function revalidate(store: DocumentStore, file: string): Promise<void> {
    try {
      const readAt = store.writes();
      const raw = await (shell.peekFile ? shell.peekFile(file) : shell.readFile(file));
      await store.reload(await lookForStore(shell, file, raw), { readAt });
    } catch (e) {
      s.claimedOpen = null;
      deps.stores?.discard(store);
      throw e;
    }
  }

  return { movedOnDisk, release, revalidate, statOf, teardownDocument, typedSinceAsked };
}
