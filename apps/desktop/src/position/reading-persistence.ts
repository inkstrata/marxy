// The reader's place in each document (positions.json) and the palette's history (history.json), kept
// across launches (lifted from app.ts). One per app instance.
import type { ReadingPosition } from '@marxy/core/src/contracts/position.ts';
import { findPlace } from '@marxy/core';
import { LayoutPersistence, type LayoutEnvelope } from '@marxy/core/src/layout/index.ts';
import type { AppShell } from '../app.ts';
import type { OwnFolderShell } from '../app-types.ts';
import { isUntitled } from '../document/untitled.ts';
import { isArchiveEntry } from '../document/entries.ts';
import { isGlanceStore } from '../document/open-glance.ts';
import { bufferOffset, fileBytesOf, fileOffset } from '../document/encoding.ts';
import {
  flushPaletteHistoryFromApp,
  loadPaletteHistory,
  resetPaletteHistoryMirror,
  trackDocumentOpen,
} from '../palette/history.ts';
import type { PaletteSession } from '../palette/session.ts';
import type { RenderedView } from '../view/rendered-view.ts';
import { PositionPersistence, type PositionPersistenceIo } from './index.ts';
import { SHARE_STAMP } from './position.ts';
import { markAt } from './place-mark.ts';
import { lands, remap, type PathMove } from '../files/moved.ts';

export interface ReadingPersistence {
  /** Reads positions.json and history.json once (nothing where Marxy has no folder of its own), and starts noting the place as the reader scrolls. */
  ensureLoaded(fallbackRoot: string): Promise<void>;
  /**
   * A view whose place is noted and flushed while `writes()` holds (default: always). With two panes on one
   * file only the writer's place is kept (`layout/restore.ts` `writerFor`). Returns what stops it.
   */
  follow(view: RenderedView, opts?: { writes?(): boolean }): () => void;
  /**
   * The place kept for `path` when its bytes are `length` long, or null. For text in another encoding the place kept is
   * the file's byte and its length the file's: it is given back as a place in `text`, the page's bytes. In a file changed
   * since the place was noted it is found again in `text` by what stood there (`place-mark.ts`), and is the byte it was
   * only when it cannot be.
   */
  storedFor(path: string, length: number, text?: Uint8Array): (ReadingPosition & { readonly share?: true }) | null;
  /**
   * A page of the app's own that keeps a place (a book's): the place kept for `path` in a page of `length` bytes made the
   * way `stamp` says, read from positions.json alone (history.json is not read for it); null when none stands.
   */
  viewerPlace(path: string, length: number, stamp: string): Promise<{ readonly byteOffset: number; readonly fraction: number } | null>;
  /** The place such a page noted, a byte of its own page; one noted before positions.json is read is kept until it is. */
  noteViewer(path: string, place: { readonly byteOffset: number; readonly fraction: number }, stamp: string): void;
  /**
   * A file or folder moved: the place kept for each file under it is kept for it at its new path, and a place noted by a page
   * before positions.json was read is carried the same. Waits for positions.json to be read.
   */
  moved(move: PathMove): Promise<void>;
  /** The paths a place is kept under, as far as positions.json has been read. */
  known(): readonly string[];
  /** Records an open in the palette's history, in order, once its root (asked for after the opens before it) is known. */
  trackOpen(path: string, root: () => Promise<string>): void;
  /** The place of `view` (every followed view by default) if it writes, written now (before another document replaces it). */
  flushReading(view?: RenderedView): Promise<void>;
  /**
   * layout.json as it was read: the columns, ratio and focus the last session left, or null where
   * there is nowhere to keep state. Reads the file once, quarantining a corrupt one.
   */
  loadLayout(): Promise<LayoutEnvelope | null>;
  /** The layout to keep; written after a pause, and at quit. Nothing is written until this is called. */
  noteLayout(envelope: LayoutEnvelope): void;
  /** The place, the layout and the palette's history, written now. */
  flush(): Promise<void>;
  /**
   * Stops noting: the scroll and pagehide listeners go, and nothing more is written. The app instance
   * that made this calls it when a later one replaces it in the same page.
   */
  close(): void;
}

/** How long a layout read may take before the launch goes on without one (it is on the way to first text). */
export const LAYOUT_READ_BUDGET_MS = 1000;

type PersistenceShell = Pick<AppShell, 'readFile' | 'readHead' | 'writeFileAtomic'> & OwnFolderShell;

/**
 * `paletteSession` is the mounted palette's session (main.ts passes it after mounting), merged into
 * history.json on quit; undefined until a palette is mounted.
 */
export function createReadingPersistence(
  shell: PersistenceShell,
  paletteSession: () => PaletteSession | undefined,
): ReadingPersistence {
  resetPaletteHistoryMirror();
  let positions: PositionPersistence | null = null;
  /** positions.json alone, read once: a book asks only for it, the launch's text document for it and history.json. */
  let positionsLoading: Promise<void> | null = null;
  /** The latest place each page noted before positions.json was read, written to it once it is. */
  const pendingViewer = new Map<string, { readonly place: { readonly byteOffset: number; readonly fraction: number }; readonly stamp: string }>();
  const viewerPosition = (path: string, place: { readonly byteOffset: number; readonly fraction: number }): ReadingPosition => ({ path, byteOffset: place.byteOffset, fraction: place.fraction, mode: 'rendered' });
  let layout: Promise<LayoutPersistence | null> | null = null;
  /** positions.json and history.json, read once; the quit flush waits for it, so it never writes over a file not yet read. */
  let loading: Promise<void> | null = null;
  let listening = false;
  let closed = false;
  /** Removes the pagehide listener, once it is installed. */
  let stopListening = (): void => {};
  /** Each followed view, and its scroll subscription once the listener is installed. */
  interface Followed {
    readonly view: RenderedView;
    readonly writes: () => boolean;
    unsubscribe: () => void;
    frame: number;
    /** The mark of the place noted last, and the byte and the text it is of. */
    marked: { readonly bytes: Uint8Array | undefined; readonly at: number; readonly mark: string | undefined } | null;
  }
  const followed = new Set<Followed>();
  /** History records opens in order even though each waits on its root (palette/history.ts). */
  let historyTracked: Promise<void> = Promise.resolve();

  /** The view's document path; null for none, and for a scratch document, which has no place to keep. */
  const pathOf = (view: RenderedView): string | null => {
    const store = view.store();
    // A glance's place is nobody's to keep: it is a cut, read-only look.
    if (isGlanceStore(store)) return null;
    const path = store?.snapshot().path ?? null;
    return isUntitled(path) || isArchiveEntry(path) ? null : path;
  };

  /** A page of the app's own in Read (an HTML file, a message) scrolls inside itself and notes its own place: the view's is the top. */
  const pageKeepsOwn = (view: RenderedView): boolean => view.mode === 'rendered' && view.viewer()?.owns('rendered') === true;

  /**
   * Keeps `p`, a place in the page `f` shows. A share of the scroll range is stamped, as such; any other but the file's top
   * is kept with the mark it is found by, made once for as long as the reader stays at the same byte of the same text.
   */
  function note(f: Followed, path: string, p: ReadingPosition): void {
    const at = inFile(f.view, path, p);
    if ('share' in p && p.share === true) return positions?.note(path, at, SHARE_STAMP);
    if (p.byteOffset === 0 && p.fraction === 0) return positions?.note(path, at);
    const bytes = f.view.store()?.snapshot().buffer.bytes; // unfolded: a place is a byte of the store's document
    if (!f.marked || f.marked.bytes !== bytes || f.marked.at !== p.byteOffset) f.marked = { bytes, at: p.byteOffset, mark: markAt(f.view, p.byteOffset) };
    positions?.note(path, at, undefined, f.marked.mark);
  }

  async function flushReading(only?: RenderedView): Promise<void> {
    if (closed || !positions) return;
    for (const f of followed) {
      if (only && f.view !== only) continue;
      const path = pathOf(f.view);
      if (!path || !f.view.document() || !f.writes() || pageKeepsOwn(f.view)) continue;
      note(f, path, f.view.position());
    }
    await positions.flush();
  }

  async function flushPaletteHistory(): Promise<void> {
    // A quit or a close before the read began (between first paint and the open's end, or with no document) leaves
    // history.json as it is: there is nothing read to merge this launch's opens into.
    if (!shell.can.ownFolder || !loading) return;
    await loading.catch(() => undefined);
    await historyTracked;
    await flushPaletteHistoryFromApp(shell, paletteSession());
  }

  /** The place as positions.json keeps it: a byte offset in the file, which for text in another encoding is not the page's. */
  function inFile<P extends ReadingPosition>(view: RenderedView, path: string, place: P): P {
    const bytes = view.store()?.snapshot().buffer.bytes;
    return bytes ? { ...place, byteOffset: fileOffset(path, bytes, place.byteOffset) } : place;
  }

  /** One sample per frame: currentPosition walks the blocks, so it must not run per scroll event. */
  function subscribe(f: Followed): void {
    f.unsubscribe();
    const sample = (): void => {
      if (f.frame !== 0) return;
      f.frame = requestAnimationFrame(() => {
        f.frame = 0;
        const path = pathOf(f.view);
        if (closed || !positions || !path || !f.view.document() || !f.writes()) return;
        // In Source the place is the line on the reading line, whichever scroller moved it there.
        const source = f.view.sourcePosition();
        if (source) return note(f, path, source);
        if (f.view.mode !== 'rendered' || pageKeepsOwn(f.view)) return;
        note(f, path, f.view.blockPosition(path, 'rendered'));
      });
    };
    const offScroller = f.view.onScroll(sample);
    // Source can scroll inside its mount (CodeMirror's `.cm-scroller`), which the view's scroller never hears of. A
    // scroll does not bubble, so it is caught on the way down.
    const sourceHost = f.view.host.sourceHost;
    sourceHost.addEventListener('scroll', sample, { capture: true, passive: true });
    f.unsubscribe = () => {
      offScroller();
      sourceHost.removeEventListener('scroll', sample, { capture: true });
    };
  }

  function installScrollPersistence(): void {
    if (listening || closed || !positions) return;
    listening = true;
    // On each followed view's scroller (the window with one pane, the pane's own with two), as the
    // view rebinds it. PositionPersistence debounces the write itself (POSITIONS_DEBOUNCE_MS), so noting on
    // every scroll event only updates an in-memory entry. Only the pane `writes()` names writes.
    for (const f of followed) subscribe(f);
    // A window close that skips shell.quit still gets the last position out.
    const onPageHide = (): void => {
      void flushReading();
      void layout?.then((file) => file?.flush());
    };
    window.addEventListener('pagehide', onPageHide);
    stopListening = () => {
      for (const f of followed) {
        f.unsubscribe();
        f.unsubscribe = () => {};
        if (f.frame !== 0) cancelAnimationFrame(f.frame);
        f.frame = 0;
      }
      window.removeEventListener('pagehide', onPageHide);
    };
  }

  /** The memory shell can say a state file is absent without a recorded `readFile`. */
  function optionalStatePresent(path: string): boolean | undefined {
    const peek = shell as PersistenceShell & { hasFile?(p: string): boolean };
    return typeof peek.hasFile === 'function' ? peek.hasFile(path) : undefined;
  }

  async function readOptionalState(path: string): Promise<Uint8Array> {
    if (optionalStatePresent(path) === false) {
      const err = new Error(`not found: ${path}`) as Error & { code: 'not-found'; path: string };
      err.code = 'not-found';
      err.path = path;
      throw err;
    }
    return shell.readFile(path);
  }

  /** The files Marxy keeps its own state in; null for a shell that has no folder for them. */
  function stateIo(): (PositionPersistenceIo & { readHead(path: string, maxBytes: number): Promise<Uint8Array> }) | null {
    if (!shell.can.ownFolder) return null;
    return {
      readFile: (path: string) => readOptionalState(path),
      readHead: (path: string, max: number) => shell.readHead(path, max),
      writeFileAtomic: (path: string, bytes: Uint8Array) => shell.writeFileAtomic(path, bytes),
      dataDirectory: async () => (await shell.configPaths()).data,
    };
  }

  /** The place kept as a share of the scroll range (a page with no blocks), when that is what is kept for `path`. */
  function shareFor(path: string, length: number): (ReadingPosition & { readonly share: true }) | null {
    const kept = positions?.positionForOpen(path, length, SHARE_STAMP) ?? null;
    return kept && kept.mode === 'rendered' ? { ...kept, share: true } : null;
  }

  function ensurePositions(): Promise<void> {
    positionsLoading ??= (async () => {
      const io = stateIo();
      if (!io) return;
      const opened = await PositionPersistence.open(io);
      positions = opened;
      for (const [path, n] of pendingViewer) if (!closed) opened.note(path, viewerPosition(path, n.place), n.stamp);
      pendingViewer.clear();
    })();
    return positionsLoading;
  }

  return {
    ensureLoaded(fallbackRoot) {
      loading ??= (async () => {
        // With no folder of its own there is nowhere to keep state: read and write nothing.
        const io = stateIo();
        if (!io) return;
        await ensurePositions();
        await loadPaletteHistory({ ...shell, readFile: readOptionalState }, fallbackRoot);
        // A later instance in the page may have closed this one while it read.
        if (!closed) installScrollPersistence();
      })();
      return loading;
    },
    follow(next, opts) {
      const f: Followed = { view: next, writes: opts?.writes ?? (() => true), unsubscribe: () => {}, frame: 0, marked: null };
      followed.add(f);
      if (listening) subscribe(f);
      return () => {
        f.unsubscribe();
        if (f.frame !== 0) cancelAnimationFrame(f.frame);
        followed.delete(f);
      };
    },
    storedFor: (path, length, text) => {
      if (isUntitled(path)) return null;
      const onDisk = fileBytesOf(path);
      const marked = text ? (positions?.markedPlace(path) ?? null) : null;
      if (text && marked) {
        const was = onDisk === null ? marked.place : { ...marked.place, byteOffset: bufferOffset(path, text, marked.place.byteOffset) };
        const found = findPlace(text, was, marked.mark);
        if (found) return { ...was, ...found };
      }
      const kept = positions?.positionForOpen(path, onDisk ?? length) ?? null;
      const stored = kept ?? shareFor(path, onDisk ?? length);
      return stored && onDisk !== null && text ? { ...stored, byteOffset: bufferOffset(path, text, stored.byteOffset) } : stored;
    },
    async viewerPlace(path, length, stamp) {
      if (isUntitled(path) || isArchiveEntry(path)) return null;
      await ensurePositions().catch((e: unknown) => console.warn(`marxy: positions.json could not be read: ${String(e)}`));
      const kept = positions?.positionForOpen(path, length, stamp) ?? null;
      return kept && kept.mode === 'rendered' ? { byteOffset: kept.byteOffset, fraction: kept.fraction } : null;
    },
    noteViewer(path, place, stamp) {
      if (closed || isUntitled(path) || isArchiveEntry(path)) return;
      if (positions) positions.note(path, viewerPosition(path, place), stamp);
      else pendingViewer.set(path, { place, stamp });
    },
    async moved(move) {
      await ensurePositions().catch(() => undefined);
      for (const [path, noted] of [...pendingViewer]) {
        const to = remap(move, path);
        if (to === null) continue;
        pendingViewer.delete(path);
        pendingViewer.set(to, noted);
      }
      await positions?.move((path) => remap(move, path), (path) => lands(move, path));
    },
    known: () => [...pendingViewer.keys(), ...(positions?.paths() ?? [])],
    trackOpen(path, root) {
      if (isUntitled(path)) return;
      historyTracked = historyTracked
        .then(root)
        .then((r) => trackDocumentOpen(path, r))
        // A failed record must not poison the chain: every later open and the quit flush wait on it.
        .catch((e: unknown) => console.warn(`marxy: history could not record ${path}: ${String(e)}`));
    },
    flushReading,
    async loadLayout() {
      layout ??= (async () => {
        const io = stateIo();
        // A shell that cannot read a bounded head has no layout to offer.
        if (!io || closed || typeof shell.readHead !== 'function') return null;
        const file = await LayoutPersistence.open(io);
        return file;
      })();
      // Never on the way to first text: a read that does not settle, or fails, is "no layout".
      const bounded = Promise.race([layout.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), LAYOUT_READ_BUDGET_MS))]);
      return (await bounded)?.saved() ?? null;
    },
    noteLayout(envelope) {
      void layout?.then((file) => file?.note(envelope));
    },
    async flush() {
      await flushReading();
      await (await layout)?.flush();
      await flushPaletteHistory();
    },
    close() {
      closed = true;
      stopListening();
      followed.clear();
      void layout?.then((file) => file?.close());
      // A write still waiting on the debounce is dropped with the rest (PositionPersistence.close).
      void positions?.close();
    },
  };
}
