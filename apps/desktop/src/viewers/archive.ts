// An archive's page: one sentence that says what it is, the
// plan (its contents to scale, pictures as themselves), the entries (a list, windowed, each saying what it reads as), and
// the preview's head for the entry under the cursor (slice A3 fills the body under it). Listed by the shell from the
// archive's directory or headers, never extracted: an entry's first 4 KB is asked for only as its row comes into view, a
// picture up to 4 MB is unpacked into memory to be drawn small and let go. The cursor walks the entries (j k, l into a
// folder, h out, z folds) and o opens one into memory in a tab of its own. Source is the hex view.
import {
  archiveLede,
  archiveSums,
  archiveTree,
  initialFolds,
  listedPartly,
  wrapOf,
} from '@marxy/core/src/viewer/archive.ts';
import type { ArchiveEntry, ArchiveListing } from '@marxy/shell-api';
import type { AppShell } from '../app-types.ts';
import { appHandle } from '../commands/app-handle.ts';
import { releasePreviews } from '../document/entries.ts';
import { partsGoTo } from '../parts/cursor.ts';
import { archiveCards } from './archive-cards.ts';
import { createFilter } from './archive-filter.ts';
import { createInnerParts } from './archive-inner.ts';
import { archiveModel } from './archive-model.ts';
import { openEntry as openEntryInto } from './archive-open.ts';
import { createPage } from './archive-page.ts';
import { createParts } from './archive-parts.ts';
import { createPictures } from './archive-pictures.ts';
import { createPlanView } from './archive-plan-view.ts';
import { createPreviewBytes } from './archive-preview-bytes.ts';
import { createPreview } from './archive-preview.ts';
import { createReadings } from './archive-readings.ts';
import { archiveReveal } from './archive-reveal.ts';
import { createRows } from './archive-rows.ts';
import { createPageState, type ArchiveApi, type ArchiveCtx, type Kept } from './archive-state.ts';
import { mostlyPictures, type TileDeps } from './archive-sheet.ts';
import { byteCard, factsCard, readingCard } from './cards.ts';
import type { ViewedFile } from './file.ts';
import { asItIs, listingExport } from './exports.ts';
import { createHexView, type HexView } from './hex.ts';
import { nextViewerId, viewerChanged } from './signal.ts';
import type { PaneViewer, ViewerPlace } from './types.ts';

// The folds, the scale, the floor and the filter, kept for the archive while the app runs (memory only, never written).
const kept = new Map<string, Kept>();

export interface ArchiveOptions {
  readonly shell: AppShell;
  readonly file: ViewedFile;
  readonly listing: ArchiveListing;
  /** The pane's section: an entry opens in a new tab of this pane. */
  readonly paneHost: HTMLElement;
  /** Where the reader was in the page this one replaces (the archive changed on disk). */
  readonly place?: ViewerPlace;
  /** Drawn as another archive's preview: compact, no preview of its own, and opening an entry opens this archive. */
  readonly embed?: { open(): void };
  /** Why a file with a reading of its own (a book) is shown as its archive: said first in the lede. */
  readonly said?: string;
}

export function createArchiveViewer(o: ArchiveOptions): PaneViewer {
  const { shell, file, listing, paneHost } = o;
  const path = file.path;
  const tree = archiveTree(listing.entries, listedPartly(listing));
  const sums = archiveSums(listing);
  const wrap = wrapOf(tree);
  const top = wrap ?? tree;
  const lede = archiveLede(listing, tree);
  // A gzip (or bzip2, xz) of one file reads as that file: a sentence says what wraps it, and the page is the file's.
  const single = listing.entries.length === 1 && listing.entries[0]!.kind === 'file' && /^(gz|bz2|xz|zst)$/.test(listing.format);
  // Inside another archive's preview there is no preview of its own, but a lone gzip's one file is still read as itself.
  const compact = o.embed !== undefined && !single;
  const packedKnown = listing.entries.some((e) => e.kind === 'file') && listing.entries.every((e) => e.kind !== 'file' || e.packed !== null);
  const state: Kept = kept.get(path) ?? { folded: initialFolds(top, listing.entries.length), asCard: false, scale: 'unpacked' };
  if (!packedKnown) state.scale = 'unpacked';
  kept.set(path, state);
  if (kept.size > 50) kept.delete(kept.keys().next().value!);

  const { nodes, parentOf, byIndex, idOf, shown } = archiveModel(tree, wrap);
  const fileNodes = [...nodes.values()].filter((n) => !n.dir && n.entry);

  const id = nextViewerId();
  let hex: HexView | null = null;
  let rev = 0;
  const s = createPageState('rendered', o.place?.scroll?.top ?? null);
  const api = {} as ArchiveApi;
  const pane = (): HTMLElement | undefined => s.host?.closest<HTMLElement>('section.marxy-pane') ?? paneHost;
  const ensureHex = (): HexView => (hex ??= createHexView(file, (offset, length) => shell.readRange(path, offset, length)));
  if (o.place?.hex) ensureHex().restore(o.place.hex);

  // ---- readings, pictures and care --------------------------------------------------------------------------------

  const readings = createReadings({
    shell,
    path,
    listing,
    alive: () => s.alive,
    changed: () => {
      rev++;
      api.refreshAll();
    },
  });
  const { readingOf, want } = readings;

  // By name: at the first open no bytes are read yet.
  state.as ??= mostlyPictures(listing, readingOf) ? 'sheet' : 'list';

  const pictures = createPictures({
    shell,
    path,
    listing,
    alive: () => s.alive,
    drawn: (index, canvas) => {
      const at = s.cells.findIndex((c) => c.kind === 'file' && c.index === index);
      const cell = at >= 0 ? s.cellEls[at] : undefined;
      if (cell) {
        cell.classList.add('marxy-arch-cell-pic');
        cell.replaceChildren(canvas);
      }
    },
  });

  // ---- Reveal and x-ray (viewers/archive-reveal.ts) -------------------------------------------------------------

  const reveal = archiveReveal({
    shell,
    path,
    listing,
    lede,
    readSize: () => s.readSize,
    head: file.head,
    changed: () => {
      rev++;
      api.draw();
      viewerChanged();
    },
    refresh: () => {
      rev++;
      if (s.page && reveal.switch.on()) {
        api.drawWindow(true);
        api.drawHead();
      }
      viewerChanged();
    },
    goTo: (index) => {
      const n = byIndex.get(index);
      if (n) setTimeout(() => partsGoTo(idOf(n)), 0);
    },
    xrayAfter: () => s.headEl,
  });

  const previewPool = createPreviewBytes({ shell, path, readingOf });

  // The preview's parts spliced under its entry's unit (viewers/archive-inner.ts).
  const innerParts = createInnerParts({
    shown: () => (s.embed && s.shownEntry ? { node: byIndex.get(s.shownEntry.index), parts: () => s.embed!.parts() } : null),
    idOf,
    open: (e) => api.openEntry(e),
  });

  const tileDeps: TileDeps = {
    shell,
    path,
    listing,
    readingOf,
    says: (n) => api.rowWords(n),
    idOf,
    go: (tid) => partsGoTo(tid),
    open: (e) => void api.openEntry(e),
    want,
  };

  const c: ArchiveCtx = {
    shell,
    path,
    file,
    listing,
    embedOwner: o.embed,
    said: o.said,
    paneHost,
    tree,
    top,
    wrap,
    lede,
    sums,
    single,
    compact,
    // Inside another archive's preview the page is the archive as it is: a filter is the tab's.
    filterable: !single && !o.embed && listing.entries.length > 0,
    packedKnown,
    state,
    nodes,
    parentOf,
    byIndex,
    fileNodes,
    idOf,
    shown,
    readings,
    pictures,
    reveal,
    previewPool,
    innerParts,
    tileDeps,
    pane,
    ensureHex,
    focused: () => appHandle()?.panes().focused?.content.viewer() === self,
    viewer: () => self,
    s,
    api,
  };

  const filter = createFilter(c);
  Object.assign(
    api,
    filter,
    createRows(c),
    createPlanView(c),
    createPreview(c),
    createParts(c),
    createPage(c),
    {
      openEntry: (e: ArchiveEntry): Promise<void> =>
        openEntryInto({ shell, path, paneHost, embed: o.embed, pane, pooled: (index) => previewPool.pooled(index), handle: appHandle }, e),
    },
  );
  filter.restoreFilter();

  // ---- the panel's cards ------------------------------------------------------------------------------------------

  const reading = readingCard({
    file,
    facts: () => null,
    shownAs: () => (state.asCard && s.mode === 'rendered' ? 'a file card and the bytes' : `an archive · ${listing.format}`),
    other: () =>
      s.mode === 'rendered'
        ? state.asCard
          ? { words: 'Show the archive’s page instead', run: () => api.setCard(false) }
          : { words: 'Show the file card and the bytes instead', run: () => api.setCard(true) }
        : null,
  });

  const { contents: archiveCard, written, holds } = archiveCards({
    listing,
    sums,
    readSize: () => s.readSize,
    lede,
    readingOf: (e) => readings.readingOf(e),
    care: () => readings.care(),
    rev: () => rev,
    tree,
    goToIndex: (index) => {
      const n = byIndex.get(index);
      if (n) partsGoTo(idOf(n));
    },
  });

  const facts = factsCard(file);
  const fileFacts = reveal.fileCard(facts);
  const byte = byteCard({ file, selected: () => hex?.selected() ?? null, bytesAt: (at, n) => hex?.bytesAt(at, n) ?? null });

  const self: PaneViewer = {
    path,
    kind: 'archive',
    group: 'archive',
    binary: true,
    owns: () => true,
    show(m, into) {
      s.mode = m;
      s.host = into;
      into.setAttribute('data-marxy-viewer', 'archive');
      api.draw();
    },
    hide() {
      s.host = null;
    },
    cards: () => (state.asCard ? { reading, facts } : { reading, contents: archiveCard, facts: fileFacts, ...(listing.comment ? { frontmatter: written } : {}), notes: holds }),
    passing: (m) => (m === 'source' || state.asCard ? [byte] : []),
    headSay: () => null,
    // The entries are walked by the cursor (j k l h z, o opens); the arrows are the bytes' in Source and on the card.
    key(e, m) {
      if (m === 'source' || state.asCard) return hex?.key(e) ?? false;
      // Esc letting the filter go is the cursor's Escape (parts/commands.ts), so one press does one thing.
      return false;
    },
    parts: (m) => (m === 'source' || state.asCard ? ensureHex().parts() : api.entryParts()),
    floor: { on: () => state.asCard, set: (on) => api.setCard(on) },
    reveal: reveal.switch,
    ...(c.filterable ? { rows: filter.rowFilter } : {}),
    panelKey: () => `${id}:${s.mode}:${state.asCard}:${hex?.selected() ?? ''}:${rev}:${s.readSize ?? ''}`,
    place() {
      const list = s.mode === 'rendered' && !state.asCard ? (s.listEl ?? s.sheet?.el ?? null) : null;
      return { hex: hex?.place(), scroll: list ? { top: list.scrollTop, left: 0 } : undefined };
    },
    land(at) {
      ensureHex().restore({ selected: at, top: null });
      return s.mode === 'rendered' && state.asCard ? 'rendered' : 'source';
    },
    exports: () => [asItIs(shell, file, 'archive'), listingExport(listing)],
    destroy() {
      filter.releaseFilter();
      s.alive = false;
      s.observer?.disconnect();
      s.observer = null;
      if (s.frame) cancelAnimationFrame(s.frame);
      readings.destroy();
      if (s.previewTimer) clearTimeout(s.previewTimer);
      // A preview still being made stops at its next look: its entry is let go just below.
      s.previewGen++;
      s.embed?.destroy();
      s.embed = null;
      reveal.destroy();
      s.sheet?.destroy();
      s.sheet = null;
      api.dropFolder();
      releasePreviews({ archive: path });
      pictures.destroy();
      hex?.destroy();
      hex = null;
      s.host = null;
      s.page = null;
    },
  };
  return self;
}
