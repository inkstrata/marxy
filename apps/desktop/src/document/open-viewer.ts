// A file shown by a viewer rather than a store: opening one, its watch, a file that failed to open.
// Part of `createOpenPath` (open.ts): its state is the one object in open-state.ts, read at call time.
import { fileTypeFor, noteContent, type ContentSignals } from '@marxy/core/src/kind/registry.ts';
import { dirname } from '@marxy/core/src/index-model/paths.ts';
import { setPaneKind } from '../pane/dom.ts';
import { clearDismissForPath } from '../notices/blocked.ts';
import { clearNotices, notify, paneOf } from '../notices/index.ts';
import { type RenderEvidence } from '../startup/measure.ts';
import type { Landing } from '../view/rendered-view.ts';
import { bytesChosen } from '../read-as/bytes-choice.ts';
import type { PaneViewer, ViewerMemory } from '../viewers/types.ts';
import type { WatchEvent } from '@marxy/shell-api';
import { effectForOpenDocument } from '@marxy/core/src/position/watch-events.ts';
import { fileOnDiskNotice, fileRemovedNotice } from '../notices/disk.ts';
import { createGone } from './gone.ts';
import { whereIs, type Where } from './where.ts';
import { documentName, isUntitled } from './untitled.ts';
import { isAppPage } from './page-address.ts';
import { entryLine, heldEntry, isArchiveEntry } from './entries.ts';
import { TypedDuringOpen, type OpenCtx } from './open-state.ts';

/**
 * Where a page of the app's own that keeps a place (a book's, an HTML page's, a message's) keeps it: positions.json, as for a
 * text document, read when the page first asks, which the page does after its first paint. None for an entry or a scratch
 * path. A page over a store (an HTML file, a message) is shown while the pane's document is the file; one with no store,
 * while the pane is viewing it.
 */
export function viewerMemory(c: OpenCtx, file: string): ViewerMemory | undefined {
  if (isUntitled(file) || isArchiveEntry(file)) return undefined;
  const { persistence } = c;
  return {
    stored: (length, stamp) => persistence.viewerPlace(file, length, stamp),
    note: (place, stamp) => {
      if (c.state.viewing === file || c.state.current?.snapshot().path === file) persistence.noteViewer(file, place, stamp);
    },
  };
}

export function createViewers(c: OpenCtx) {
  const { shell, view, persistence, index, doc, serially, ownsTitle, currentPath, paneHostOf, deps } = c;
  const s = c.state;

  /** An archive's entry says what it is while its tab is open: an entry, in memory, not on disk, not editable. */
  function sayEntry(file: string): void {
    const entry = isArchiveEntry(file) ? heldEntry(file) : null;
    if (entry && currentPath() === file) notify({ kind: 'info', text: entryLine(entry) }, { pane: paneOf(doc) });
  }

  const rememberFor = (file: string): ViewerMemory | undefined => viewerMemory(c, file);

  /**
   * A file that is not a text buffer: no store, no parse, never read whole. Its viewer draws Read (the image
   * page, or the file card with the bytes beside it) and Source (the hex view); `at` is a byte the hex view lands on, in
   * whichever mode shows it. What was open before goes first, as for any open.
   */
  async function showViewerFor(file: string, signals: ContentSignals | null, at: Landing | undefined): Promise<RenderEvidence> {
    const place = s.carriedPlace;
    s.carriedPlace = undefined;
    const { createViewer } = await import('../viewers/index.ts');
    const made = await createViewer({ shell, path: file, signals, paneHost: paneHostOf(), place, remember: rememberFor(file), kit: deps.kit?.() ?? undefined });
    const byte = typeof at === 'number' ? at : at?.byteOffset;
    const mode = byte !== undefined && made.land ? made.land(byte) : undefined;
    if (s.closed) {
      made.destroy();
      throw new Error('closed while the file was read');
    }
    if (c.store.typedSinceAsked()) {
      made.destroy();
      throw new TypedDuringOpen();
    }
    c.store.teardownDocument(false, s.keepLeaving && file !== currentPath());
    s.detected = null;
    s.ruleRead = undefined;
    s.openedInSource = false;
    s.scratchLabel = undefined;
    s.scratchSaveIn = undefined;
    setPaneKind(paneHostOf(), null);
    clearDismissForPath(file);
    clearNotices(paneOf(doc));
    s.viewing = file;
    await shell.mark('file_read', Date.now(), `bytes=${made.binary ? 0 : -1} viewer=${made.kind}`);
    const evidence = await view.showViewer(made, {
      mode,
      onMounted: () => {
        s.pageIn?.();
        for (const follow of [...s.followers]) follow(null);
      },
    });
    if (ownsTitle()) document.title = `${documentName(file)} — Marxy`;
    // An entry is in memory, and nothing on disk changes it.
    if (!isArchiveEntry(file) && !isAppPage(file)) void watchViewer(file);
    return evidence;
  }

  /** A file that could not be opened is the pane's file now: the floor's card says so, and the tab, head and panel follow it. */
  async function showFailed(file: string, e: unknown): Promise<void> {
    s.scratchLabel = undefined;
    s.scratchSaveIn = undefined;
    clearNotices(paneOf(doc));
    try {
      const { createFailedViewer } = await import('../viewers/failed.ts');
      if (s.closed) return;
      s.viewing = file;
      await view.showViewer(createFailedViewer({ path: file, error: e }), {
        onMounted: () => {
          s.pageIn?.();
          for (const follow of [...s.followers]) follow(null);
        },
      });
      if (ownsTitle()) document.title = `${file.split('/').pop()} — Marxy`;
    } catch (shown) {
      console.warn(`marxy: the card for ${file} could not be shown: ${String(shown)}`);
      s.viewing = null;
      deps.selection()?.afterRender();
      view.showRenderedChrome();
      // A read error names the path, and a path is not markup.
      const message = document.createElement('p');
      message.textContent = String(e);
      doc.replaceChildren(message);
    }
  }

  async function watchViewer(file: string): Promise<void> {
    try {
      const watch = await shell.watch(dirname(file), (events) => {
        deps.heard?.(events);
        void serially(() => viewerFileChanged(file, events));
      });
      // Another file, or this one opened again, took the pane while the watch was set up.
      if (s.closed || s.viewing !== file || s.viewerWatch) watch.close();
      else s.viewerWatch = watch;
    } catch (e) {
      console.warn(`marxy: not watching ${dirname(file)}: ${String(e)}`);
      await shell.mark('watch_failed', Date.now(), String(e));
    }
  }

  /** The file of the viewer's page when it has gone. Its bytes were never held whole, so no new file is offered for it. */
  const gone = createGone({
    path: () => (s.closed ? null : s.viewing),
    exists: (path) => shell.stat(path).then((stat) => stat !== null, () => false),
    serially,
    followed: deps.followed,
    say: () => fileRemovedNotice({ pane: paneOf(doc) }),
    back: (path) => viewerFileChanged(path, [{ kind: 'modified', path }]),
  });

  function sayOnDisk(): void {
    gone.over();
    fileOnDiskNotice({ pane: paneOf(doc) });
  }

  /**
   * The file a viewer shows changed on disk: its page is made again from what is there now, at the reader's place. Nothing
   * says what changed (the fence). A file gone keeps its page and says so, as a text file's does; renamed, it follows.
   */
  async function viewerFileChanged(file: string, events: readonly WatchEvent[]): Promise<void> {
    if (s.closed || s.viewing !== file) return;
    const effect = effectForOpenDocument(events, file);
    if (effect.action === 'ignore') return;
    if (effect.action === 'gone') return gone.lost();
    if (effect.action === 'follow') return void (await viewerRenamedTo(file, effect.path));
    sayOnDisk();
    const place = view.viewer()?.place?.();
    const signals = (await shell.detectFiles?.([file]).then((found) => found[0] ?? null, () => null)) ?? null;
    if (s.closed || s.viewing !== file) return;
    if (signals) noteContent(file, signals);
    // Bytes that read as text now open as text, through the whole open.
    if (fileTypeFor(file).kind !== 'binary' && !bytesChosen(file)) {
      await c.open.openReplacing(file, undefined, undefined, true);
      return;
    }
    const { createViewer } = await import('../viewers/index.ts');
    let made: PaneViewer;
    try {
      made = await createViewer({ shell, path: file, signals, paneHost: paneHostOf(), place, remember: rememberFor(file) });
    } catch (e) {
      // Caught mid-write: the page stays as it was, and the write's last event makes it again.
      console.warn(`marxy: ${file} could not be read again: ${String(e)}`);
      return;
    }
    if (s.closed || s.viewing !== file) {
      made.destroy();
      return;
    }
    await view.showViewer(made, {
      mode: view.mode,
      onMounted: () => {
        s.pageIn?.();
        for (const follow of [...s.followers]) follow(null);
      },
    });
  }

  /** The file a viewer shows was renamed: its page is made again under the new name, when the file is there. */
  async function viewerRenamedTo(file: string, to: string): Promise<Where> {
    const where = await whereIs(shell, file, to);
    if (s.closed || s.viewing !== file) return 'moved';
    if (where === 'lost') gone.lost();
    else sayOnDisk();
    // Another file has its name: the page is that one's now, as it is when a file is written over.
    if (where === 'stays') await viewerFileChanged(file, [{ kind: 'modified', path: file }]);
    if (where !== 'moved') return where;
    const place = view.viewer()?.place?.();
    // First, so the page under the new name finds what was kept; again once it is shown, for the place the old page noted as it went.
    await deps.pathMoved?.(file, to);
    s.carriedPlace = place;
    const stopped = await c.open.openReplacing(to, undefined, undefined, false, false);
    s.carriedPlace = undefined;
    if (stopped) {
      // It had gone on by then: nothing was replaced.
      await deps.pathMoved?.(to, file, true);
      gone.lost();
      return 'lost';
    }
    await deps.pathMoved?.(file, to, true);
    return 'moved';
  }

  /** Another of the window's watches heard where the file a viewer shows here went (`files/heard.ts`). */
  const viewerRenamed = (from: string, to: string): Promise<Where> =>
    serially(async () => (s.closed || s.viewing !== from ? 'moved' : viewerRenamedTo(from, to)));

  return { sayEntry, showFailed, showViewerFor, viewerRenamed, notGone: gone.over };
}
