// After the first screens: the stored place, deferred work, the folder's index, the watch, and whether a repeat open has anything to read.
// Part of `createOpenPath` (open.ts): its state is the one object in open-state.ts, read at call time.
import { dirname } from '@marxy/core/src/index-model/paths.ts';
import { whenIdle } from '../startup/idle-work.ts';
import { yieldToEventLoop } from '../startup/yield.ts';
import { type DocumentStore } from './store.ts';
import { isUntitled } from './untitled.ts';
import { isAppPage } from './page-address.ts';
import { isArchiveEntry } from './entries.ts';
import type { OpenCtx } from './open-state.ts';
import { type FileStamp, sameStamp } from './open-state.ts';

export function createFinish(c: OpenCtx) {
  const { shell, view, persistence, index, config, watches } = c;
  const s = c.state;

  /** After `first_text`, positions.json may ask to move the document already on screen. */
  async function restorePersistedPosition(): Promise<void> {
    if (!s.current || !view.document() || view.viewer()?.bytesHidden) return;
    const { path, buffer } = s.current.snapshot();
    const stored = persistence.storedFor(path, buffer.bytes.length, buffer.bytes);
    // Code the reader put in Source opens there again: the launch's document too, decided before readings.json was in.
    if (!s.openedInSource && c.kind.keptInSource(path) && view.mode === 'rendered') {
      s.openedInSource = true;
      s.landing = stored?.byteOffset ?? 0;
      await view.showSource(s.landing);
      return;
    }
    if (!stored) return;
    // A landing asked since the page was shown (a link followed at once) is newer than the stored place: it stays.
    if (view.landedSinceOpen()) return;
    s.landing = stored.byteOffset;
    // A file that opens in Source is already in Source; its stored place is a byte in it, not a block of a page.
    if (s.openedInSource) {
      if (view.mode === 'source') await view.showSource(stored.byteOffset);
      return;
    }
    // A place kept in Source is a line, not a fraction of a block: its block, at the top. A place kept
    // in Rendered is held where the reader left the line in its block, through the passes that set the page.
    view.landOn(stored.mode === 'source' ? stored.byteOffset : stored);
  }

  /** The file's folder (or repository) becomes a place, so Places and the crumbs read the same for a text file and a viewer's. */
  function holdFolder(file: string, bytes?: Uint8Array): void {
    // A folder that cannot be read is no place; the page already shown stays as it is.
    s.indexing = index.ensureFor(file, bytes).catch((e: unknown) => console.warn(`marxy: the folder of ${file} could not be indexed: ${String(e)}`));
    void s.indexing;
  }

  /** A viewer's folder is held at idle, after its decoders have had the thread; nothing in the viewer waits for the index. */
  function holdViewerFolder(file: string): void {
    if (isUntitled(file) || isAppPage(file)) return;
    void whenIdle(async () => holdFolder(file)).catch(() => undefined);
  }

  /**
   * After the first screens: typeset, the stored place (`firstOpen`: the launch's document, whose
   * positions.json is read only now, after first text), deferred start-up and the user theme at idle,
   * the mode, the watch and the title.
   */
  async function finishDocumentOpen(file: string, opts: { at?: number; firstOpen?: boolean; sliced?: boolean } = {}): Promise<void> {
    // A file that opens in Source was shown there by `readAndShow`, with no page made: nothing is typeset
    // and there is no page for images, math or highlighting; the Rendered pass waits for the reader's first ask.
    const inSource = s.openedInSource;
    if (opts.firstOpen) await persistence.ensureLoaded(dirname(file));
    if (opts.sliced) await yieldToEventLoop();
    if (!inSource) await view.typeset();
    if (opts.firstOpen) await restorePersistedPosition();
    const deferred = inSource ? null : view.deferredWork(file);
    // A scratch document is in no repository: it is not indexed, watched or offered a theme beside it. Nor is an
    // archive's entry, which is in memory only.
    const scratch = isUntitled(file) || isArchiveEntry(file) || s.glance !== null;
    await whenIdle(async () => {
      await deferred?.();
      if (!scratch) holdFolder(file, s.current?.snapshot().buffer.bytes);
      await config.startUserTheme();
    });
    await shell.mark('position_restored', Date.now());
    // The stored place may have put code the reader left in Source back there (`restorePersistedPosition`).
    if (!inSource && !s.openedInSource) view.showRenderedChrome();
    if (!scratch) {
      await config.offerThemeDocument(file);
      // While the rest of a page shown from its first part is still coming, a reload would set the page whole on this
      // thread: the watch starts once it is in, and reads what changed meanwhile as it does for any open.
      const rest = view.coming(Number.POSITIVE_INFINITY);
      const store = s.current;
      if (store && rest) void rest.then(() => (s.current === store && !s.closed ? startWatch(store, store.snapshot().path) : undefined)).catch((e: unknown) => console.warn(`marxy: ${file} is not watched: ${String(e)}`));
      else if (store) await startWatch(store, file);
    }
    await c.save.refreshTitle();
  }

  /**
   * The store's watch starts, and the file is compared with the read the page was made from: a change made while the page
   * was being made happened before any event could be heard, and is read now as an event for it would be. A store with
   * no stamp (taken from the registry, or a shell with no `stat`) was checked another way, or cannot be.
   */
  async function startWatch(store: DocumentStore, file: string): Promise<void> {
    const watch = await watches.watch(store);
    const stamped = s.readStamp?.file === file ? s.readStamp : null;
    s.readStamp = null;
    let shown: FileStamp | null = null;
    if (s.current === store) {
      const now = await c.store.statOf(file);
      const then = stamped ? await stamped.stat : now;
      if (then && now && !sameStamp(then, now)) {
        await watch.catchUp().catch((e: unknown) => console.warn(`marxy: the change to ${file} made while it opened was not read: ${String(e)}`));
      }
      shown = now;
    }
    if (s.current === store && watch.live()) {
      s.settled = store;
      s.settledStamp = shown;
      s.settledWatch = watch;
    }
  }

  /** The open document's open ended with its folder watched and nothing unsaved or waiting on the reader: disk and page agree. */
  function isSettledAndClean(): boolean {
    return s.current !== null && s.settled === s.current && view.document() !== null && !c.save.hasUnsavedChanges() && s.current.conflict() === null;
  }

  /**
   * Whether the settled page is still what the file holds. The watch says so when it hears of a change, but its event can be
   * late (a network or synced folder is polled every two seconds): the file's size and times are compared with the ones the
   * page was made under, and a change is read now, as that event would. False when that cannot be told (no `stat`).
   */
  async function stillCurrent(file: string): Promise<boolean> {
    const then = s.settledStamp;
    const watch = s.settledWatch;
    if (!then || !watch) return false;
    const now = await c.store.statOf(file);
    if (!now) return false;
    if (!sameStamp(then, now)) {
      await watch.catchUp();
      s.settledStamp = now;
    }
    return true;
  }

  return { finishDocumentOpen, holdViewerFolder, isSettledAndClean, stillCurrent };
}
