// The open path (lifted from app.ts): read a file, open its store, show it in the view, typeset,
// restore the stored place, run the deferred start-up and the user theme, watch it and title it; and
// `boot`, a launch's first open (or its frontispiece). The open store is a field of the object
// `createOpenPath` returns, never module state, so a second app instance in one page starts clean.
// Every edit, save and fold of the open document goes through its store here.
import type { WatchEvent } from '@marxy/shell-api';
import { Abandoned, otherSpellings, type Buffer, type DetectResult } from '@marxy/core';
import type { AppShell, OpenDocumentState } from '../app.ts';
import { confirmLeaveDocument } from '../close.ts';
import type { PieceSource } from '../frontispiece/pieces.ts';
import type { IndexService } from '../index/service.ts';
import type { KitContext } from '../kits/context.ts';
import { setPaneKind } from '../pane/dom.ts';
import type { ReadingPersistence } from '../position/reading-persistence.ts';
import { save, type SaveResult } from '../save.ts';
import type { RenderedSelection } from '../selection/view.ts';
import { type LaunchMeasure } from '../startup/measure.ts';
import { type AppConfig } from '../theme/app-config.ts';
import type { TrustController } from '../trust/controller.ts';
import type { RenderedView } from '../view/rendered-view.ts';
import type { DocumentWatch } from './live-reload.ts';
import type { PaneViewer } from '../viewers/types.ts';
import { endWorking } from '../render/working.ts';
import type { Spelling } from '../files/spelling.ts';
import type { StoreRegistry } from './registry.ts';
import type { ScratchNames } from '../drafts/keeper.ts';
import { type DocumentSnapshot, type DocumentStore } from './store.ts';
import { isUntitled } from './untitled.ts';
import { isAppPage } from './page-address.ts';
import type { GlanceOpen } from './open-glance.ts';
import type { Where } from './where.ts';
import { isArchiveEntry } from './entries.ts';
import type { OpenRun } from './open-run.ts';
import { createOpenState, gate, sourceHeld, TypedDuringOpen, type OpenCtx } from './open-state.ts';
import { createKind } from './open-kind.ts';
import { createStores } from './open-store.ts';
import { createSaving } from './open-save.ts';
import { createReading } from './open-read.ts';
import { createParsing } from './open-parse.ts';
import { createViewers } from './open-viewer.ts';
import { createFinish } from './open-finish.ts';
import { createBoot } from './open-boot.ts';

/**
 * How a document is opened (`AppHandle.open`, `PaneSet.openIn`, a pane's `open` and `replace`): `at` is a
 * byte held at the reading line; `onLanded` runs once the document is on screen in the pane it was opened
 * in, never when the open is refused or the reader dismisses the unsaved-edits prompt.
 * `onCommitted` (a pane's `open`, and `PaneSet.openIn`) runs once the open goes ahead, before anything is read or shown, and
 * on the same terms (never on a Dismiss): state that must not lag the page across its awaits, such as a link
 * history, is set there.
 * `reread` asks for the file to be read again even when it is the settled, clean document on screen: a choice that changes how
 * a file is read (its kind or its source reading) is applied by opening it again.
 * `onGivenUp` runs instead of `onLanded` when the open went ahead (`onCommitted` ran) and was then stopped because a newer open
 * was asked for: what `onCommitted` recorded for a page that was never shown is undone there.
 * `run` makes the open one of a run (Places' *Open all*): see `OpenRun`. Such an open settles only once the question it put up
 * over unsaved edits is answered and what the answer opens is on screen; a question not answered with a yes stops the run.
 * `scratch` is what a scratch path (`untitled.ts`) opens: the bytes the document was born with, and a label
 * for its window title, and `saveIn`, the folder its Save As opens in (*New file here*). A scratch path another pane
 * already shows needs none.
 */
export interface OpenOptions {
  readonly at?: number;
  readonly onLanded?: () => void;
  readonly onCommitted?: () => void;
  readonly reread?: boolean;
  /** Read at most `max` bytes on rest and show the file read-only, saying so when it is cut (`open-glance.ts`); the file is not marked opened, watched or remembered. */
  readonly glance?: GlanceOpen;
  readonly onGivenUp?: () => void;
  readonly run?: OpenRun;
  readonly scratch?: { readonly bytes: Uint8Array; readonly label?: string; readonly saveIn?: string };
}

/** The window's live reload: one watch per store, started by whichever pane shows it first. */
export interface StoreWatches {
  /** The store's watch; asking again for a store already watched starts nothing. */
  watch(store: DocumentStore): Promise<DocumentWatch>;
  /** The watch started for `store`, or null when none was. */
  of(store: DocumentStore): Promise<DocumentWatch> | null;
}

export interface OpenPathDeps {
  readonly shell: AppShell;
  /** The view every open shows its store in: one pane's. */
  readonly view: RenderedView;
  /**
   * The stores open in the window, one per path: a document another pane already shows is shown
   * through its store rather than read and parsed again. Without it, each open makes its own store.
   */
  readonly stores?: StoreRegistry;
  /** Told of each save of a store made here, just before it is written (`StoreIo.beforeSave`). */
  readonly beforeSave?: (bytes: Uint8Array) => Promise<void>;
  /** The window's watches: a store is watched once, however many panes show it, and follows its own path. */
  readonly watches: StoreWatches;
  /** Every view in the window that shows `store`, left to right, this one included. */
  viewsOver(store: DocumentStore): readonly RenderedView[];
  readonly persistence: ReadingPersistence;
  readonly index: IndexService;
  readonly trust: TrustController;
  readonly measure: LaunchMeasure;
  readonly config: AppConfig;
  selection(): RenderedSelection | null;
  /** The pieces a launch with no document chooses from; null is the bundled Commonplace. */
  readonly pieces: readonly PieceSource[] | null;
  /** Resolves once a store whose name a Save as has taken has given way (displaced.ts), so the path has one store and one watch. */
  displaced?(): Promise<void>;
  /** What the document with no file at `path` was opened as: its label and the folder its Save as opens in, whichever pane shows it now. */
  scratchNames?(path: string): ScratchNames | undefined;
  /**
   * True while another pane is on screen: a large document is then read in slices with the event loop
   * given back between them, so the other pane keeps painting and scrolling. Unset, or false for a window's
   * only pane, which has nothing else to keep alive and reads at once, the fastest road to first text.
   */
  sliced?(): boolean;
  /** A file the pane shows as a viewer (a picture, a PDF) was renamed by another program: what is kept for it follows (`files/moved.ts`). */
  pathMoved?(from: string, to: string, again?: boolean): Promise<unknown>;
  /** Spells what is opened as the disk writes it (`files/spelling.ts`); without it a path is opened as it is asked for. */
  readonly spelling?: Spelling;
  /** Every batch a viewer's watch hears (`files/heard.ts`). */
  heard?(events: readonly WatchEvent[]): void;
  /** Settles once every rename heard so far is followed or left: a viewer's file is not said to be gone before. */
  followed?(): Promise<void>;
  /** This open path's document titles the window (the focused pane's); unset, it always does. */
  ownsTitle?(): boolean;
  /** What a page of the app's own is given (kits/context.ts); null before the app is made. */
  kit?(): KitContext | null;
}

export interface OpenPath {
  /** The launch: the document `argv` names (the shell's arguments when it names none), else the frontispiece. */
  boot(argv: readonly string[]): Promise<void>;
  /** `AppHandle.open`: after any open under way, and asking first over unsaved edits. */
  open(path: string, opts?: OpenOptions): Promise<void>;
  /** `open` without asking: the caller already has (closing the left pane). */
  replace(path: string, opts?: OpenOptions): Promise<void>;
  /**
   * `replace` for a caller already on this view's queue, so it does not queue (a watch following a rename
   * on disk): `at` is the byte held at the reading line.
   */
  follow(path: string, at: number): Promise<boolean>;
  /** The file a viewer shows here (`store()` is null) was moved from `from` to `to`, another folder than the one it is watched in. */
  viewerRenamed(from: string, to: string): Promise<Where>;
  /**
   * Shows this pane's path again through the store the registry now holds for it, at the place it was; for a caller already
   * on this view's queue. False, with nothing replaced, when the page was typed in before the other could take its place.
   */
  rejoin(): Promise<boolean>;
  currentPath(): string | null;
  /** Counts what has been asked to open here, from the moment it is asked: what waits to move the page sees that something newer was. */
  asks(): number;
  /** What a scratch document was opened as ("a.md against b.md"), for its tab; undefined for a file or an unnamed scratch. */
  scratchLabel(): string | undefined;
  /** The open document's store, or null (a file shown by a viewer has none). */
  store(): DocumentStore | null;
  /** The page of the app's own the pane shows (an image, the file card), or null for the text views. */
  viewer(): PaneViewer | null;
  /**
   * What the open document was decided to be when it opened: the kind and every reason that fired.
   * Decided once per open and kept through live reloads; null when nothing is open. The kind chip reads it here.
   */
  detected(): DetectResult | null;
  openDocument(): OpenDocumentState | null;
  onDocumentChange(cb: (open: OpenDocumentState | null) => void): () => void;
  /** The store's buffer differs from disk, or Source holds text not yet folded into it. */
  hasUnsavedChanges(): boolean;
  commitEdit(next: Buffer): Promise<void>;
  /** Source text into the store (`commitSource`), before a save or a rename reads the buffer. */
  foldSource(): Promise<void>;
  save(opts?: { as?: boolean }): Promise<SaveResult>;
  /** The same save for a document no pane shows (left/held.ts): one with no file asks where it goes, and what there is to say is said here. */
  saveUnseen(store: DocumentStore): Promise<SaveResult>;
  refreshTitle(): Promise<void>;
  /** The open store closes (and its watch with it), and nothing opens after this. */
  close(): void;
}

function documentState(snap: DocumentSnapshot): OpenDocumentState {
  // Read through the snapshot: a document that opened in Source has no parse until something asks for one.
  return {
    path: snap.path,
    buffer: snap.buffer,
    get ast() {
      return snap.ast;
    },
    get nodeMap() {
      return snap.nodeMap;
    },
  };
}

/**
 * The one range by which `next` differs from `bytes`, widened so neither end cuts a UTF-8 sequence;
 * null when they are the same bytes.
 */
function byteChange(bytes: Uint8Array, next: Uint8Array): { start: number; end: number; replacement: Uint8Array } | null {
  const limit = Math.min(bytes.length, next.length);
  let prefix = 0;
  while (prefix < limit && bytes[prefix] === next[prefix]) prefix++;
  if (prefix === bytes.length && prefix === next.length) return null;
  let suffix = 0;
  while (suffix < limit - prefix && bytes[bytes.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix++;
  const continues = (b: number | undefined): boolean => b !== undefined && (b & 0xc0) === 0x80;
  while (prefix > 0 && (continues(bytes[prefix]) || continues(next[prefix]))) prefix--;
  while (suffix > 0 && (continues(bytes[bytes.length - suffix]) || continues(next[next.length - suffix]))) suffix--;
  return { start: prefix, end: bytes.length - suffix, replacement: next.subarray(prefix, next.length - suffix) };
}

/** How long an open waits for a save under way, from the save's start, before it asks about the edits instead. */
const SAVE_WAIT_MS = 2000;

export function createOpenPath(deps: OpenPathDeps): OpenPath {
  const { shell, view, persistence, index, trust, config } = deps;
  const doc = view.host.article;
  const s = createOpenState();
  const serially = <T>(fn: () => Promise<T>): Promise<T> => view.serially(fn);
  const ownsTitle = (): boolean => deps.ownsTitle?.() ?? true;
  const currentPath = (): string | null => s.current?.snapshot().path ?? s.viewing;
  /** The pane's section, for what a viewer keeps per tab. */
  const paneHostOf = (): HTMLElement => doc.closest<HTMLElement>('section.marxy-pane') ?? doc;
  /** Every view in the window over `store`; this view alone for a store no pane shows yet. */
  const viewsOf = (store: DocumentStore): readonly RenderedView[] => {
    const over = deps.viewsOver(store);
    return over.includes(view) ? over : [view, ...over];
  };
  /** An open stops at its next slice once a newer one was asked for. */
  const newerAsked = (): boolean => s.running !== 0 && s.asked > s.running;

  // The modules reach one another through `c` at call time, so they are made before any of them runs.
  const c = {
    deps, shell, view, persistence, index, trust, measure: deps.measure, config, doc, watches: deps.watches, state: s,
    serially, ownsTitle, currentPath, paneHostOf, viewsOf, newerAsked,
  } as OpenCtx;
  c.kind = createKind(c);
  c.store = createStores(c);
  c.save = createSaving(c);
  c.read = createReading(c);
  c.parse = createParsing(c);
  c.viewer = createViewers(c);
  c.finish = createFinish(c);
  c.open = { openReplacing: (...args) => openReplacing(...args) };
  c.boot = createBoot(c);

  /**
   * Opens `file` in this pane. Resolves true when the open stopped over typing that arrived in the document on screen while
   * `file` was read: nothing was replaced, nothing is asked here, and what the caller does about it is its own (`open` asks, in the
   * same open; a rename's follow keeps the typing under the new name).
   */
  async function openReplacing(file: string, at?: number, scratch?: OpenOptions['scratch'], again = false, keep = true): Promise<boolean> {
    if (s.closed) return false;
    s.gaveUp = false;
    s.keepLeaving = keep;
    // What the document on screen holds now: the entry's ask (or its Discard, or the answer to typing during an earlier read)
    // covered exactly this; typing after it is new, and is asked about again.
    s.typedBase = s.current ? { store: s.current, version: s.current.snapshot().version, writes: s.current.writes(), views: new Map(c.viewsOf(s.current).map((v) => [v, sourceHeld(v)])) } : null;
    const openPath = currentPath();
    s.marked = null;
    if (deps.spelling && file !== openPath && !s.glance && !isUntitled(file) && !isArchiveEntry(file) && !isAppPage(file)) {
      // Before anything is looked up under it: the place, the notes and the rest are under the disk's spelling.
      file = await deps.spelling.opened(file);
      s.marked = file;
      if (s.closed) return false;
    } else if (deps.spelling && file !== openPath && isAppPage(file)) {
      const files = deps.kit?.()?.files;
      if (files) file = await deps.spelling.address(file, files.mark);
      if (s.closed) return false;
    }
    s.openedAs = file;
    // An app page asked for at another address of the page already shown answers in place: nothing is read or drawn again.
    if (!again && !at && isAppPage(file) && openPath !== null && file !== openPath && s.viewing === openPath && view.viewer()?.retarget?.(file)) {
      s.viewing = file;
      for (const follow of [...s.followers]) follow(null);
      await c.save.refreshTitle();
      return false;
    }
    // A scratch document asked for again, with no bytes to open it from: it is already here, and nothing
    // else could say what it was (there is no file to read back).
    if (!again && file === openPath && isUntitled(file) && !scratch && view.document()) return false;
    if (openPath && file !== openPath) await persistence.flushReading(view);
    const shownViewer = s.viewing === file ? view.viewer() : null;
    if (!again && file === openPath && shownViewer?.land && at !== undefined) {
      const mode = shownViewer.land(at);
      // Already on this view's queue: the switch runs after it, never awaited here.
      if (mode !== view.mode) void view.setMode(mode);
      return false;
    }
    if (!again && file === openPath && view.document() && at !== undefined) {
      // A heading in the document already on screen: move, do not read and set it again.
      if (view.mode === 'source') await view.leaveSource();
      view.landOn(at);
      return false;
    }
    const before = { current: s.current, viewing: s.viewing };
    const chunks = gate();
    // Until this open's page is in, a mode press is dropped: it meant the page the reader was looking at. After that it means
    // the page they see now, and runs on the view's queue once the open has ended.
    const endOpen = view.beginOpen();
    s.pageIn = endOpen;
    try {
      await c.read.readAndShow(file, at, chunks.promise, scratch, again && s.detected !== null ? 'keep' : 'now');
      chunks.release();
      if (!isUntitled(file) && !isArchiveEntry(file) && !isAppPage(file) && !s.glance) {
        persistence.trackOpen(file, () => index.rootFor(file));
        // Not for a reload of what is already open: the list is of what the reader opened.
        if (!again) void shell.noteRecent?.(file);
      }
      c.viewer.sayEntry(file);
      if (s.viewing === file) {
        c.finish.holdViewerFolder(file);
        await c.save.refreshTitle();
        return false;
      }
      await c.finish.finishDocumentOpen(file, { at, sliced: s.openedInSlices });
      return false;
    } catch (e) {
      chunks.release();
      // The pane was closed under the open: nothing is shown, written or torn down for a page that is gone.
      if (s.closed) return false;
      // Typed in while this was read: nothing was replaced, and the typing is kept.
      // Or its file had gone on by then, for a page that follows a rename: it stays, and the watch says what is so.
      const goneOn = !keep && s.current === before.current && s.viewing === before.viewing && (e as { code?: unknown } | null)?.code === 'not-found';
      if (e instanceof TypedDuringOpen || goneOn) {
        if (s.claimedOpen && s.claimedOpen !== s.current) c.store.release(s.claimedOpen);
        s.claimedOpen = null;
        return true;
      }
      // Nothing of the last document may outlive the page that showed it.
      if (s.claimedOpen && s.claimedOpen !== s.current) c.store.release(s.claimedOpen);
      s.claimedOpen = null;
      // Given up for a newer open: that page is the one the reader asked for, and no failure is shown for this one. Where
      // nothing was replaced yet, the page that was on screen stays until the newer open puts its own in its place.
      if (e instanceof Abandoned && newerAsked()) {
        s.gaveUp = true;
        if (s.current !== before.current || s.viewing !== before.viewing) {
          c.store.teardownDocument(false, s.keepLeaving && file !== currentPath());
          s.detected = null;
          setPaneKind(doc.closest('section.marxy-pane'), null);
        }
        return false;
      }
      c.store.teardownDocument(false, s.keepLeaving && file !== currentPath());
      s.detected = null;
      setPaneKind(doc.closest('section.marxy-pane'), null);
      await c.viewer.showFailed(file, e);
      return false;
    } finally {
      endWorking(paneHostOf(), view.coming(Number.POSITIVE_INFINITY));
      endOpen();
    }
  }

  /**
   * Asks over the unsaved edits of the document on screen for an open that waits for the answer: one that stopped over typing
   * (`openReplacing` resolved true), whose `go` opens the file again, unasked, or one of a run. `stay` runs on Dismiss (or when
   * the question goes unanswered). Where nothing would be lost (the document shows in another pane too) it goes on at once.
   * `passed` says that something newer was asked for: typed in while the answer's save ran, the document is not asked about again.
   * Neither runs on the queue an open holds: the reader's answer is not waited for there.
   */
  function ask(go: () => void | Promise<void>, stay: () => void, passed?: () => boolean): void {
    s.asking++;
    s.askedAt = s.requests;
    const over = (then: () => void | Promise<void>) => (): void | Promise<void> => {
      s.asking--;
      return then();
    };
    if (!confirmLeaveDocument(view, over(go), over(stay), passed)) void over(go)();
  }

  /** `openReplacing` for an entry with no callbacks: typing during its read is asked about, and the answer opens the file again. */
  async function openAsking(file: string, at?: number, scratch?: OpenOptions['scratch'], again = false): Promise<void> {
    if (!(await openReplacing(file, at, scratch, again))) return;
    ask(() => void serially(() => openReplacing(file, at, scratch, again, true).then(() => undefined)), () => undefined);
  }

  let asks = 0;

  /** `openNamed`, once a name that may be the open document under another spelling has been put to the disk. */
  async function open(file: string, opts?: OpenOptions): Promise<void> {
    asks++;
    const shown = currentPath();
    if (!deps.spelling || shown === null || otherSpellings(shown, [file]).length === 0) return openNamed(file, opts);
    // Taken for another document, it would ask to leave the typing in the very file it opens.
    const request = s.requests;
    const named = await deps.spelling.opened(file);
    // Another was asked for meanwhile: this one is the older, and nothing was recorded for it yet.
    if (s.closed || s.requests !== request) return;
    return openNamed(named, opts);
  }

  function openNamed(file: string, opts?: OpenOptions): Promise<void> {
    const group = opts?.run;
    // Compared and counted in one step, with nothing awaited between: whatever else is asked for comes before it, and stops
    // the run, or after it, and is the newer open.
    if (group?.last && (group.last.of !== s || group.last.request !== s.requests)) group.stopped = true;
    if (group?.stopped) return Promise.resolve();
    // The document on screen asked for while the question over its own edits stands (its row clicked, a heading in it) asks for
    // nothing newer than the open the question holds: the reader looks at the page, and their answer still opens that file. Not
    // where something else was asked for since: that one is what the click takes back.
    const stays = s.asking > 0 && s.askedAt === s.requests && file === currentPath();
    if (!stays) s.requests++;
    const request = s.requests;
    /** Something newer was asked for: this open has no page to come to. A scratch document is never given up. */
    const passed = (): boolean => !opts?.scratch && s.requests !== request;
    if (group) group.last = { of: s, request: s.requests };
    const run = () => {
      // A scratch document is made from bytes already in hand, and its callers wait for it to land: it is never given up.
      const ticket = stays ? s.asked : ++s.asked;
      const givenUp = (): boolean => !opts?.scratch && ticket < s.asked;
      /** A question about typing during the read: settles once it is answered and the open it held has run its course. */
      let answer: Promise<void> | null = null;
      /** The open once, and what follows it: stopped for a newer open (its history entry undone), landed, or asking about typing. */
      const attempt = async (): Promise<void> => {
        s.running = opts?.scratch ? 0 : ticket;
        s.glance = opts?.glance ?? null;
        let typed: boolean;
        try {
          typed = await openReplacing(file, opts?.at, opts?.scratch, false, true);
        } finally {
          s.running = 0;
        }
        // Typed over while it was read, and another file asked for since: that one asks, and its question is not taken down.
        if (typed && passed()) {
          if (group) group.stopped = true;
          opts?.onGivenUp?.();
          return;
        }
        // Typed over while it was read: the reader is asked, inside this open (its callbacks wait for the answer and run once,
        // with the outcome), and the queue is left free meanwhile.
        if (typed) {
          answer = new Promise((done) =>
            ask(
              () =>
                void serially(async () => {
                  // Asked past while the question stood: the newer open has the page, and this one never lands.
                  if (passed() || givenUp()) opts?.onGivenUp?.();
                  else await attempt();
                }).finally(done),
              () => {
                if (group) group.stopped = true;
                opts?.onGivenUp?.();
                done();
              },
              passed,
            ),
          );
          return;
        }
        // Stopped for a newer open: what was recorded for it is undone, and it never lands.
        if (s.gaveUp) {
          s.gaveUp = false;
          opts?.onGivenUp?.();
          return;
        }
        // Only once `file` is on screen: after a confirmed "Save and open" too, never on the old document.
        if (currentPath() === s.openedAs) opts?.onLanded?.();
      };
      const turn = serially(async () => {
        // Asked past while it waited for the open before it: the reader never saw this one, and nothing is read for it.
        if (givenUp()) return;
        // The document already on screen, asked for again with nowhere to go (a second launch, Finder, a
        // drag, the palette on the current document): reading it back from disk would drop unsaved edits.
        if (file === currentPath() && opts?.at === undefined && c.save.hasUnsavedChanges()) return;
        // Settled, clean and watched, its page is what the file holds: nothing is read or parsed again.
        if (file === currentPath() && opts?.at === undefined && !opts?.scratch && !opts?.reread && c.finish.isSettledAndClean() && (await c.finish.stillCurrent(file))) {
          opts?.onCommitted?.();
          opts?.onLanded?.();
          return;
        }
        opts?.onCommitted?.();
        await attempt();
      });
      if (!group) return turn;
      // Waited for here, off the queue, which stays free for whatever the reader asks for meanwhile.
      return turn.then(async () => {
        while (answer) {
          const asked = answer;
          answer = null;
          await asked;
        }
      });
    };
    // Another document over unsaved edits asks first (save / discard / dismiss), as a close does. Moving
    // within the open document, or opening with nothing unsaved, goes straight through.
    // Only this pane's unsaved edits ask, and the notice names, sits in and saves this pane's
    // document: the guard finds the pane by its view.
    const leave = (): Promise<void> => {
      if (file === currentPath() || !c.save.hasUnsavedChanges()) return run();
      if (!group) {
        const over = s.current;
        let gone = Promise.resolve();
        // Asked past while the answer's save ran: the newer open has the page, and maybe typing of its own. A scratch document
        // comes to whatever page there is by then, and asks over that one's edits if it is another.
        const go = (): Promise<void> => (gone = passed() ? Promise.resolve() : s.current === over ? run() : leave());
        ask(go, () => undefined, passed);
        return gone;
      }
      // One of a run: the next would put its own question in this one's place, so it waits for the answer.
      return new Promise<void>((done, failed) => {
        const stop = (): void => {
          group.stopped = true;
          done();
        };
        // Asked past while the answer's save ran: the newer open has the page.
        ask(() => (passed() ? stop() : run().then(done, failed)), stop, passed);
      });
    };
    // Edits a save is just now writing are asked about only if it leaves them unsaved, or is taking too long to wait for.
    if (s.saving?.store !== s.current || file === currentPath()) return leave();
    return s.saving.over.then(() => {
      // Asked past while it waited, or its pane closed: nothing was recorded for it.
      if (!s.closed && !passed()) return leave();
      if (group) group.stopped = true;
    });
  }

  /**
   * Makes `next` the open document's bytes, as one `apply` of the range by which it differs, labelled
   * `edit`; disk is updated only on explicit save. Bytes equal to the buffer change nothing in
   * the store, but the page is set again, as it always was for this call.
   */
  function commitEdit(next: Buffer): Promise<void> {
    return serially(async () => {
      const open = s.current;
      if (!open || next.path !== open.snapshot().path || !view.document()) throw new Error('the edited document is no longer open');
      // `next` was built from the bytes before the reader typed; applying it would be folded back over by
      // the typed text, or lose the typed text. Refused, nothing written.
      if (view.sourceHasUnfoldedEdits()) throw new Error('Source holds text not yet in the document; leave Source or save first');
      const snap = open.snapshot();
      const change = byteChange(snap.buffer.bytes, next.bytes);
      if (change === null) {
        view.repaint();
      } else {
        // folded: refused above while Source holds unfolded text
        await open.apply({
          range: { file: snap.path, start: change.start, end: change.end },
          replacement: new TextDecoder().decode(change.replacement),
          label: 'edit',
          baseVersion: snap.version,
        });
      }
      await view.settled();
    });
  }

  return {
    scratchLabel: c.save.scratchLabel,
    boot: (argv) => serially(() => c.boot.boot(argv)),
    open,
    replace: (file, opts) => {
      // The reader's doing (the left pane closed over the right), so newer than a run of opens still going: counted as asked.
      asks++;
      s.requests++;
      return serially(async () => {
        s.glance = opts?.glance ?? null;
        await openAsking(file, opts?.at, opts?.scratch);
        if (currentPath() === s.openedAs) opts?.onLanded?.();
      });
    },
    currentPath,
    asks: () => asks,
    store: () => s.current,
    viewer: () => view.viewer(),
    detected: () => s.detected,
    openDocument: () => (s.current ? documentState(s.current.snapshot()) : null),
    onDocumentChange(cb) {
      let unsubscribe: (() => void) | null = null;
      const follow = (next: DocumentStore): void => {
        unsubscribe?.();
        unsubscribe = next.subscribe((snap, change) => cb(change.kind === 'close' ? null : documentState(snap)));
      };
      const opened = (next: DocumentStore | null): void => {
        if (next === null) {
          unsubscribe?.();
          unsubscribe = null;
          cb(null);
          return;
        }
        follow(next);
        cb(documentState(next.snapshot()));
      };
      if (s.current) follow(s.current);
      s.followers.add(opened);
      return () => {
        s.followers.delete(opened);
        unsubscribe?.();
        unsubscribe = null;
      };
    },
    hasUnsavedChanges: c.save.hasUnsavedChanges,
    commitEdit,
    foldSource: c.save.foldSource,
    async save(opts) {
      const open = s.current;
      if (!open) return 'failed';
      const saving = save(c.save.saveDeps(open), opts);
      // Over once the store has settled too: what is typed during the write goes in behind it, and is unsaved. A write that
      // does not come back (a dead network drive) holds up no open for longer than `SAVE_WAIT_MS`.
      const over = new Promise<void>((go) => {
        const late = setTimeout(go, SAVE_WAIT_MS);
        const done = (): void => {
          clearTimeout(late);
          go();
        };
        saving.then(() => open.whenSettled(done), done);
      });
      const mine = { store: open, over };
      s.saving = mine;
      void over.then(() => {
        if (s.saving === mine) s.saving = null;
      });
      const result = await saving;
      // The store's subscription refreshes the title on a save; resolve once it has.
      await view.settled();
      return result;
    },
    saveUnseen: (store) => save(c.save.saveDeps(store)),
    refreshTitle: c.save.refreshTitle,
    // A follow that stopped over typing resolves with nothing replaced: the watch sees the document still unsaved and keeps the
    // typing under the new name (`retarget`), where an open would ask.
    follow: async (file, at) => !(await openReplacing(file, at, undefined, false, false)),
    viewerRenamed: c.viewer.viewerRenamed,
    async rejoin() {
      const file = currentPath();
      if (file === null || isUntitled(file)) return true;
      const { detected } = s;
      // The file at the path is another now: its kind is decided afresh, not kept as for the same document shown again.
      s.detected = null;
      const typed = await openReplacing(file, view.position().byteOffset, undefined, true, false);
      if (typed) s.detected = detected;
      return !typed;
    },
    close() {
      s.closed = true;
      s.followers.clear();
      s.viewerWatch?.close();
      s.viewerWatch = null;
      c.viewer.notGone();
      if (s.claimedOpen && s.claimedOpen !== s.current) c.store.release(s.claimedOpen);
      s.claimedOpen = null;
      if (s.current) c.store.release(s.current);
      s.current = null;
      s.viewing = null;
      s.detected = null;
    },
  };
}

