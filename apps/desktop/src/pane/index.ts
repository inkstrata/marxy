// The window's panes as the composition root builds them: the first pane adopted from the page,
// and for each pane a view on its own article and an open path that shows documents in it, through
// the window's one store registry. Pane wiring is added here, one line each.

import type { AppShell } from '../app-types.ts';
import type { AppContext } from '../commands/registry.ts';
import { createOpenPath, type OpenPath, type OpenPathDeps } from '../document/open.ts';
import { oneWatchPerStore, watchDocument } from '../document/live-reload.ts';
import { releaseEntriesNotShown } from '../document/entries.ts';
import { createStoreRegistry, type StoreRegistry } from '../document/registry.ts';
import type { DocumentStore } from '../document/store.ts';
import { createDisplaced } from '../document/displaced.ts';
import { createUntitledNamer, documentName, isUntitled } from '../document/untitled.ts';
import { isArchiveEntry } from '../document/entries.ts';
import { onEncodingChoice } from '../document/encoding.ts';
import { installVersionRecorder } from '../versions/recorder.ts';
import { sameBytes } from '../versions/store.ts';
import { createKeeper, type Keeper, type ScratchNames } from '../drafts/keeper.ts';
import { offerDrafts, type Offer } from '../drafts/offer.ts';
import { heldStores, onHeld, settle, storeToStage } from '../left/held.ts';
import { hasUnsaved } from '../unsaved.ts';
import { createSince, growsByNature, type SinceTracker } from '../since/since.ts';
import { createMoved, type Moved } from '../files/moved.ts';
import { createArrivals } from '../files/arrived.ts';
import { createRenamesHeard, type RenamesHeard } from '../files/heard.ts';
import { createSpelling, type Spelling } from '../files/spelling.ts';
import { stillThere, type Where } from '../document/where.ts';
import { kindsMoved } from '../commands/kind.ts';
import { buildAppContext } from '../selection/bind.ts';
import type { RenderedSelection } from '../selection/view.ts';
import { createRenderedView, type RenderedView, type RenderedViewDeps, type ViewHost } from '../view/rendered-view.ts';
import { setSourceChosen } from '../read-as/source-choice.ts';
import { landsInRead } from '../source/default-mode.ts';
import { createDivider } from './divider.ts';
import { adoptFirstPane, type PaneParts, type Slot } from './dom.ts';
import { followAnyDocument } from './any-document.ts';
import { createPaneSet, type Pane, type PaneContent, type PaneSet } from './pane-set.ts';
import { installScroll } from './scroll.ts';
import { installLookPainter } from '../look/paint.ts';

export { MAX_PANES, type Pane, type PaneContent, type PaneSet } from './pane-set.ts';
export { idsForSlot, type Slot } from './dom.ts';

/** A pane's content: its view and the open path that shows documents in it. */
export type AppPane = PaneContent & OpenPath & {
  /** `cb` on each change typed in the pane's Source or in a block open in place; returns the unsubscribe. */
  onTyped(cb: () => void): () => void;
};

export interface PanesDeps {
  readonly shell: AppShell;
  /** What every pane's view shares: the trust controller, the asset roots, the launch measure, the root lookup. */
  readonly view: Pick<RenderedViewDeps, 'trust' | 'assetRoots' | 'measure' | 'rootFor' | 'keymap' | 'contextMenus' | 'markNames' | 'nearNames'>;
  /** What every pane's open path shares. The first pane alone launches (`pieces`) and holds the selection. */
  readonly open: Omit<OpenPathDeps, 'view' | 'stores' | 'selection' | 'shell' | 'watches' | 'viewsOver' | 'displaced' | 'scratchNames' | 'beforeSave'>;
  /** The selection on the first pane's article. */
  selection(): RenderedSelection | null;
  /** The registry context commands on the first pane's article run in. */
  context(): AppContext;
}

/**
 * The first pane's view starts on the window's scroller (`installScroll` moves it to its section while
 * a second pane is shown) and keeps `data-marxy-mode` on <body>, as the one view always has; a second
 * pane scrolls in its own section and carries its own mode.
 */
function hostFor(parts: PaneParts, slot: Slot): ViewHost {
  return slot === 0
    ? { article: parts.article, scroller: document.documentElement, sourceHost: parts.source, modeHost: document.body }
    : { article: parts.article, scroller: parts.host, sourceHost: parts.source, modeHost: parts.host };
}

/** The panes, and what every view they made and have not destroyed has running (the harness's leak check). */
export type AppPanes = PaneSet<AppPane> & {
  /** What follows a path when a file or folder is renamed or moved (`files/moved.ts`): the watcher and the file verbs say so once, each holder registers its own. */
  readonly moved: Moved;
  /** Renames every watch of the window hears, for its pages and tabs (`files/heard.ts`). */
  readonly renames: RenamesHeard;
  /** One spelling for each file, as the disk writes it (`files/spelling.ts`). */
  readonly spelling: Spelling;
  debugCounts(): { typesetters: number; resizeObservers: number };
  /**
   * Shows `bytes` as a scratch document: in the other pane when two are open (D's rule), else the
   * focused one. Asks first over unsaved edits there, as any open does: the pane then comes back before the reader has
   * answered, and `onLanded` runs only if the answer opens the scratch. The pane, or null when refused.
   */
  openScratch(
    bytes: Uint8Array,
    opts?: ScratchNames & { readonly onLanded?: () => void; readonly beside?: boolean; readonly onPath?: (path: string) => void },
  ): Promise<Pane<AppPane> | null>;
  /** What the document at `path` is called: the label it was opened with when it has no file and was given one, else its name. */
  nameOf(path: string): string;
  /** `cb` runs when any pane's document opens, changes or closes, whichever code path opened it. */
  onAnyDocumentChange(cb: () => void): () => void;
  /** Source text typed in any pane that shows `store` goes into it, as one history entry (`foldWholeStore`, commands/edits.ts). */
  foldStore(store: DocumentStore): Promise<void>;
  /** One store per open document, shared by the panes and by the left section's staged files (left/held.ts). */
  readonly stores: StoreRegistry;
  /** Keeps the changes that are not saved, for the start after a crash (drafts/keeper.ts); null where Marxy has no folder of its own. */
  readonly drafts: Keeper | null;
  /** What earlier starts kept and nobody has answered yet (drafts/offer.ts). */
  left(): Offer | null;
  /** What other programs changed in each open file since the reader last saw it (`since/since.ts`). */
  readonly since: SinceTracker;
};

/** Stores kept open for tabs the reader left: three, and none over 16 MB, so a long session holds a bounded few. */
const WARM_STORES = 3;
const WARM_MAX_BYTES = 16 * 1024 * 1024;

export function createPanes(deps: PanesDeps): AppPanes {
  const { shell } = deps;
  const moved = createMoved();
  /** Stores whose folder could not be watched: nothing would tell a warm one its file changed. */
  const unwatched = new WeakSet<DocumentStore>();
  let savedHere: SinceTracker['saved'] | null = null;
  const stores = createStoreRegistry({
    onClosed: (path) => shell.forgetRead?.(path),
    onSaved: (path, was, now) => savedHere?.(path, was, now),
    onDisplaced: (store) => displaced.giveWay(store),
    warm: {
      limit: WARM_STORES,
      keeps(store) {
        const snap = store.snapshot();
        return !snap.dirty && store.conflict() === null && !unwatched.has(store) && !isUntitled(snap.path) && !isArchiveEntry(snap.path) && snap.buffer.bytes.length <= WARM_MAX_BYTES;
      },
    },
  });
  // A store kept for a file read under another encoding would show the old reading.
  const offEncoding = onEncodingChoice((path) => {
    stores.drop(path);
    since.forget(path);
  });
  /** Scratch paths for this window: never one twice, so two scratch documents never share a history. */
  const untitled = createUntitledNamer();
  /** What each scratch document was opened as, for what is kept of it. */
  const scratches = new Map<string, ScratchNames>();
  /** Every view made and not yet destroyed: a pane that went without its view going shows up here. */
  const live = new Set<RenderedView>();
  const { main, parts: first } = adoptFirstPane();
  /** Set once the set exists: the first pane's content is made while it is built. */
  let set: PaneSet<AppPane> | null = null;
  /** Set once the panes it follows exist. */
  let drafts: Keeper | null = null;

  const spelling = createSpelling({
    shell,
    known: () => moved.known(),
    async move(from, to) {
      const open = [...stores.warm(), ...(set?.panes ?? []).map((pane) => pane.content.store())].find((s) => s?.snapshot().path === from);
      // Said as a move heard again: what both spellings hold is the one file's, and neither side is dropped.
      await moved.move(from, to, { again: true });
      if (open && open.snapshot().path === from) await open.rename(to);
    },
  });

  const renames = createRenamesHeard({
    shell,
    known: () => moved.known(),
    // Shown by a pane, kept warm for its tab, or held with a change not yet saved: its own watch and this one follow it the same
    // way, once. One a replace opened, which no page has shown, has no watch.
    own(path) {
      const store = stores.held(path) ?? stores.warm().find((s) => s.snapshot().path === path) ?? null;
      const watched = store !== null && (showing(store).length > 0 || watches.of(store) !== null) ? store : null;
      const viewed = (set?.panes ?? []).filter((pane) => pane.content.store() === null && pane.path() === path);
      if (watched === null && viewed.length === 0) return null;
      return async (to) => {
        // The store's own watch, started now for a page still being made: it follows once that is in.
        let where: Where = watched ? await (await watches.watch(watched)).renamed(path, to) : 'moved';
        for (const pane of viewed) where = await pane.content.viewerRenamed(path, to);
        return where;
      };
    },
    async move(from, to) {
      const staged = stores.held(from);
      await moved.move(from, to);
      // Kept warm under the old name: its tab opens the new one afresh.
      stores.drop(from);
      // Its change not yet saved goes to the new name with it, unless a save has made the old one again.
      if (staged && staged.snapshot().path !== to) await staged.rename(to, { if: async () => !(await stillThere(shell, from, to)) });
    },
  });

  /** What came into the projects lately, to offer for a file that has gone. One a pane has already needs no offer. */
  const arrivals = createArrivals({
    index: deps.open.index,
    holds: async (path, bytes) => sameBytes(await shell.peekFile(path), bytes),
    shown: (path) => stores.held(path) !== null,
  });

  /** The panes that show `store`, left to right: the views its one watch reloads. */
  const panesOver = (store: DocumentStore): Pane<AppPane>[] => (set?.panes ?? []).filter((pane) => pane.content.store() === store);
  const showing = (store: DocumentStore): AppPane[] => panesOver(store).map((pane) => pane.content);
  const viewsOver = (store: DocumentStore): RenderedView[] => showing(store).map((pane) => pane.view);
  /** Source text typed in any pane that shows `store` goes into it: every pane's, whichever is focused. */
  const foldStore = async (store: DocumentStore): Promise<void> => {
    await showing(store)[0]?.foldSource();
  };

  /** Runs `fn` on every view's queue of the store, left to right, so it cannot interleave with an open or a mode switch in either. */
  const seriallyOver = <T>(store: DocumentStore, fn: () => Promise<T>): Promise<T> => {
    const queues = viewsOver(store);
    const run = (i: number): Promise<T> => (i >= queues.length ? fn() : queues[i]!.serially(() => run(i + 1)));
    return run(0);
  };

  const scratchPath = (names: ScratchNames): string => {
    const path = untitled.next(names.file);
    scratches.set(path, names);
    return path;
  };
  const displaced = createDisplaced({
    showing: (store) => panesOver(store).map(({ host, content }) => ({ host, content })),
    serially: seriallyOver,
    held: (store) => stores.views(store) > 0,
    foldStore,
    unsaved: (store) => set !== null && hasUnsaved({ panes: () => app }, store),
    scratchPath,
    show(store) {
      const { path, buffer } = store.snapshot(); // unfolded: no pane shows it, so nothing is typed in it
      void set?.openIn('focused', path, { scratch: { bytes: buffer.bytes } });
    },
  });

  /**
   * One watch per store, the window's and not a pane's: the store is reloaded once however many panes
   * show it, each pane is put at its own place, and a change is asked of every pane's Source before it is
   * adopted. Its work runs on every view's queue of the store (`seriallyOver`); it is not re-entered through a queue (`follow`
   * does not queue).
   */
  const watches = oneWatchPerStore((store) =>
    watchDocument(store, () => viewsOver(store), {
      shell,
      pathMoved: (from, to, again) => moved.move(from, to, { again }),
      open: async (path, at, view) => {
        return showing(store).find((p) => p.view === view)?.follow(path, at);
      },
      serially: (fn) => seriallyOver(store, fn),
      taken(path) {
        const there = stores.held(path);
        return there !== null && there !== store;
      },
      foldSource: () => foldStore(store),
      async renamed(path) {
        const focused = set?.focused;
        if (focused?.content.store() === store) document.title = `${documentName(path)} — Marxy`;
        for (const pane of showing(store)) deps.selection()?.forArticle(pane.view.host.article)?.afterRender();
        await focused?.content.refreshTitle();
      },
      unseen: () => stores.markUnseen(store),
      adrift: () => drafts?.adrift(store),
      heard: (events) => void renames.hear(events),
      followed: () => renames.hear([]),
      arrivals,
      dropKept: () => stores.warm().includes(store) && stores.drop(store.snapshot().path),
      watching(ok) {
        if (ok) return void unwatched.delete(store);
        unwatched.add(store);
        // Kept before its watch failed: read on return.
        stores.markUnseen(store);
      },
      changed(path) {
        void deps.open.index.rootFor(path).then((root) => deps.open.index.refresh(root));
      },
    }),
  );

  function content(parts: PaneParts, slot: Slot): AppPane {
    let openPath: OpenPath | null = null;
    let self: AppPane | null = null;
    const typing = new Set<() => void>();
    // The command context is the first pane's; a second pane's task click edits its own store, never the
    // focused one's. The selection is the window's one, told about this pane's page.
    const selection = (): RenderedSelection | null => deps.selection()?.forArticle(parts.article) ?? null;
    const context =
      slot === 0
        ? deps.context
        : (): AppContext => ({ ...buildAppContext(null), shell: shell as unknown as AppContext['shell'], document: openPath?.store() ?? null });
    const view = createRenderedView(hostFor(parts, slot), {
      ...deps.view,
      shell,
      selection,
      context,
      refreshTitle: () => openPath?.refreshTitle() ?? Promise.resolve(),
      // Code put in Source by the reader opens there again; put back in Read, it lands as code does.
      modeChosen: (path, mode) => {
        if (landsInRead(path)) setSourceChosen(path, mode === 'source');
      },
      typed: () => {
        drafts?.typed(view);
        for (const cb of [...typing]) cb();
      },
      leaving: () => drafts?.leaving(view),
    });
    live.add(view);
    openPath = createOpenPath({
      ...deps.open,
      pathMoved: (from, to, again) => moved.move(from, to, { again }),
      heard: (events) => void renames.hear(events),
      followed: () => renames.hear([]),
      spelling,
      shell,
      view,
      stores,
      watches,
      viewsOver,
      beforeSave: async (bytes) => drafts?.beforeSave(bytes),
      displaced: () => displaced.settled(),
      scratchNames: (path) => scratches.get(path),
      selection,
      pieces: slot === 0 ? deps.open.pieces : null,
      sliced: () => set !== null && set.panes.length > 1,
      // The window title is the focused pane's document: a pane opening beside it does not take it.
      ownsTitle: () => set === null || set.focused.content === self,
    });
    const path = openPath;
    self = {
      ...path,
      view,
      onTyped(cb) {
        typing.add(cb);
        return () => void typing.delete(cb);
      },
      destroy() {
        path.close();
        view.destroy();
        live.delete(view);
      },
    };
    return self;
  }

  const panes = createPaneSet<AppPane>({
    main,
    first,
    content,
    mark: (name, data) => void shell.mark(name, Date.now(), data),
  });
  set = panes;
  // Local versions: each store the panes open is followed, and a copy kept before each save and before each
  // outside change, after first text; none at its open. Here and not in app.ts, which the composition-root gate holds under 300 lines.
  const versions = installVersionRecorder({ shell, panes, rootFor: (path) => deps.open.index.rootFor(path), ready: deps.view.measure.ready });
  if (shell.can.ownFolder) {
    drafts = createKeeper({
      shell,
      panes,
      rootFor: (path) => deps.open.index.rootFor(path),
      held: { stores: heldStores, onChange: onHeld },
      scratch: (path) => scratches.get(path),
      ready: deps.view.measure.ready,
      window,
    });
  }
  // What another program changes in an open file, against what the reader last had in front of them.
  const since = createSince({
    shown: () => panes.panes.flatMap((pane) => {
      const store = pane.content.store();
      return store ? [{ store, grows: growsByNature(store.snapshot().path, pane.kind()) }] : [];
    }),
    onAnyDocumentChange: (cb) => followAnyDocument(panes, cb),
  });
  savedHere = since.saved;
  // Its earlier copies are filed under the new name when a file is renamed (the key is made from the path).
  const offMoved = [
    moved.register('reading place', (move) => deps.open.persistence.moved(move), () => deps.open.persistence.known()),
    moved.register('kind chosen', kindsMoved(shell, deps.open.index)),
    moved.register('what changed since it was last seen', (move) => since.moved(move)),
    moved.register('trust', (move) => deps.view.trust.moved(move), () => deps.view.trust.known()),
    versions && moved.register('earlier copies', (move) => versions.moved(move)),
  ];
  const destroyPanes = panes.destroy;
  installScroll(panes);
  // Each pane painted from the look engine with its own context, once looks are on.
  const looks = installLookPainter(panes, { shell, ready: deps.view.measure.ready, folder: deps.open.config.folder });
  panes.onSplit((m) => createDivider(panes, m, deps.view.contextMenus?.()).destroy);
  // An archive's entry no pane shows has no tab left (the frame drops it): its bytes go.
  panes.onChange((e) => {
    if (e.kind === 'open' || e.kind === 'close') releaseEntriesNotShown(panes.panes.map((pane) => pane.path()));
  });
  // Focus moves the window title to the focused pane's document.
  panes.onChange((e) => {
    if (e.kind !== 'focus') return;
    const path = panes.focused.content.currentPath();
    if (path !== null) document.title = `${documentName(path)} — Marxy`;
    void panes.focused.content.refreshTitle();
  });
  let offer: Offer | null = null;
  const app: AppPanes = Object.assign(panes, {
    moved,
    renames,
    spelling,
    destroy() {
      offEncoding();
      arrivals.stop();
      since.destroy();
      stores.clearWarm();
      looks.stop();
      for (const off of offMoved) off?.();
      void versions?.stop();
      offer?.stop();
      drafts?.stop();
      destroyPanes();
    },
    openScratch(bytes: Uint8Array, opts?: Parameters<AppPanes['openScratch']>[1]) {
      const path = scratchPath({ label: opts?.label, saveIn: opts?.saveIn, file: opts?.file });
      opts?.onPath?.(path);
      return panes.openIn(opts?.beside || panes.panes.length > 1 ? 'other' : 'focused', path, {
        scratch: { bytes },
        onLanded: opts?.onLanded,
      });
    },
    nameOf: (path: string) => scratches.get(path)?.label ?? documentName(path),
    stores,
    drafts,
    left: () => offer,
    since,
    foldStore,
    onAnyDocumentChange: (cb: () => void) => followAnyDocument(panes, cb),
    debugCounts() {
      let typesetters = 0;
      let resizeObservers = 0;
      for (const view of live) {
        const counts = view.debugCounts();
        typesetters += counts.typesetters;
        resizeObservers += counts.resizeObservers;
      }
      return { typesetters, resizeObservers };
    },
  });
  // What an earlier start left unsaved is asked about once the first text is on the page.
  offer =
    drafts &&
    offerDrafts({
      keeper: drafts,
      shell,
      panes,
      storeAt: (path) => stores.held(path),
      openFile: (path, landed) => panes.openIn('focused', path, { onLanded: landed }),
      stage: async (path) => {
        const front = panes.focused.content.store();
        if (!front || stores.held(path) || !(front.snapshot().dirty || panes.focused.view.sourceHasUnfoldedEdits())) return null;
        const store = await storeToStage({ panes: () => app, shell }, path);
        return typeof store === 'string' ? null : { store, settle: () => settle(store) };
      },
      openPage: async (text, label) => (await app.openScratch(new TextEncoder().encode(text), { label, beside: panes.canSplit?.() ?? true })) !== null,
      openNew: async (names, landed) => {
        let path = '';
        const onLanded = (): void => {
          const store = stores.held(path);
          if (store) landed(store);
        };
        await app.openScratch(new Uint8Array(0), { ...names, beside: panes.canSplit?.() ?? true, onPath: (p) => (path = p), onLanded });
      },
      onDocument: app.onAnyDocumentChange,
      ready: deps.view.measure.ready,
    });
  if (offer) offMoved.push(moved.register('unsaved changes waiting for an answer', (move) => offer.moved(move)));
  return app;
}
