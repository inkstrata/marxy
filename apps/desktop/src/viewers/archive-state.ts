// What the parts of an archive's page share: the archive as it is (its tree, its readings), the page's one mutable state,
// and the calls the parts make on each other. The state is read at call time through `c.s`; never take a changing field
// out of it once.
import type { ArchiveLede, ArchiveNode, ArchiveRow, ArchiveSums } from '@marxy/core/src/viewer/archive.ts';
import type { ArchiveFilter } from '@marxy/core/src/viewer/archive-filter.ts';
import type { PlanCell } from '@marxy/core/src/viewer/archive-plan.ts';
import type { ArchiveEntry, ArchiveListing } from '@marxy/shell-api';
import type { ViewedFile } from './file.ts';
import type { HexView } from './hex.ts';
import type { AppShell } from '../app-types.ts';
import type { ArchiveReveal } from './archive-reveal.ts';
import type { EntriesAs, FolderTiles, Sheet, TileDeps } from './archive-sheet.ts';
import type { InnerParts } from './archive-inner.ts';
import type { Pictures } from './archive-pictures.ts';
import type { PreviewBytes } from './archive-preview-bytes.ts';
import type { Readings } from './archive-readings.ts';
import type { Embed } from './embed.ts';
import type { PartTree, PaneViewer, ViewMode } from './types.ts';
import type { FilterApi } from './archive-filter.ts';
import type { PageApi } from './archive-page.ts';
import type { PartsApi } from './archive-parts.ts';
import type { PreviewApi } from './archive-preview.ts';
import type { RowsApi } from './archive-rows.ts';
import type { PlanApi } from './archive-plan-view.ts';

export const n2 = (n: number): string => n.toLocaleString('en-GB');
export const cap1 = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** A row's height, as frame.css draws it: the window of rows is placed by it. */
export const ROW_H = 26;
/** Rows drawn above and below the view. */
export const OVERSCAN = 30;
/** An archive of up to this many files is read whole at open (its readings, its lede); a larger one as its rows show. */
export const READ_ALL_UNDER = 500;
/** The preview follows the cursor once it has rested this long, as the Line's preview does. */
export const PREVIEW_PAUSE = 120;

export type Scale = 'unpacked' | 'packed';

export interface Kept {
  folded: Set<string>;
  asCard: boolean;
  scale: Scale;
  /** The entries as a list or a sheet: set once at the first open, by whether it is mostly pictures. */
  as?: EntriesAs;
  /** The Line's `=`: the query the entries are kept by, as written. */
  filter?: string;
}

/** The page as it is drawn now: every element, window and timer the parts of the page share. */
export interface PageState {
  alive: boolean;
  host: HTMLElement | null;
  mode: ViewMode;
  /** Where the list is to be scrolled to once the page is laid out. */
  scrollBack: number | null;
  page: HTMLElement | null;
  ledeEl: HTMLElement | null;
  planEl: HTMLElement | null;
  underEl: HTMLElement | null;
  listEl: HTMLElement | null;
  rowsEl: HTMLElement | null;
  headEl: HTMLElement | null;
  bodyEl: HTMLElement | null;
  rows: ArchiveRow[];
  rowAt: Map<string, number>;
  drawnFrom: number;
  drawnTo: number;
  readonly drawnRows: Map<string, HTMLElement>;
  headId: string | null;
  runIds: Set<string>;
  observer: ResizeObserver | null;
  frame: number;
  cells: PlanCell[];
  readonly cellEls: HTMLElement[];
  filter: ArchiveFilter | null;
  /** The files matching, and for each folder how many of them it holds; null with no filter. */
  matched: Set<ArchiveNode> | null;
  readonly holding: Map<ArchiveNode, number>;
  embed: Embed | null;
  /** The element the shown embed is drawn in, inside the body. */
  slotEl: HTMLElement | null;
  /** The entry the body shows, and whether it was read whole. */
  shownEntry: { index: number; whole: boolean } | null;
  /** A lone file's unpacked size, once the page has read all of it: what the archive itself does not say for sure. */
  readSize: number | null;
  /** The entry the body is on its way to, while it is read. */
  coming: number | null;
  previewTimer: number;
  previewGen: number;
  sheet: Sheet | null;
  folderShown: { id: string; tiles: FolderTiles } | null;
  partsTree: PartTree | null;
}

export function createPageState(mode: ViewMode, scrollBack: number | null): PageState {
  return {
    alive: true,
    host: null,
    mode,
    scrollBack,
    page: null,
    ledeEl: null,
    planEl: null,
    underEl: null,
    listEl: null,
    rowsEl: null,
    headEl: null,
    bodyEl: null,
    rows: [],
    rowAt: new Map(),
    drawnFrom: -1,
    drawnTo: -1,
    drawnRows: new Map(),
    headId: null,
    runIds: new Set(),
    observer: null,
    frame: 0,
    cells: [],
    cellEls: [],
    filter: null,
    matched: null,
    holding: new Map(),
    embed: null,
    slotEl: null,
    shownEntry: null,
    readSize: null,
    coming: null,
    previewTimer: 0,
    previewGen: 0,
    sheet: null,
    folderShown: null,
    partsTree: null,
  };
}

/** Each part's calls the others make; filled by the factory, called only after it has built them all. */
export type ArchiveApi = FilterApi & PageApi & PartsApi & PreviewApi & RowsApi & PlanApi & {
  /** An entry opened into memory in a tab of its own. */
  openEntry(e: ArchiveEntry): Promise<void>;
};

export interface ArchiveCtx {
  readonly shell: AppShell;
  readonly path: string;
  readonly file: ViewedFile;
  readonly listing: ArchiveListing;
  readonly embedOwner: { open(): void } | undefined;
  readonly said: string | undefined;
  readonly paneHost: HTMLElement;
  readonly tree: ArchiveNode;
  readonly top: ArchiveNode;
  readonly wrap: ArchiveNode | null;
  readonly lede: ArchiveLede;
  readonly sums: ArchiveSums;
  readonly single: boolean;
  readonly compact: boolean;
  readonly filterable: boolean;
  readonly packedKnown: boolean;
  readonly state: Kept;
  readonly nodes: ReadonlyMap<string, ArchiveNode>;
  readonly parentOf: ReadonlyMap<ArchiveNode, ArchiveNode>;
  readonly byIndex: ReadonlyMap<number, ArchiveNode>;
  readonly fileNodes: readonly ArchiveNode[];
  idOf(n: ArchiveNode): string;
  shown(p: string): string;
  readonly readings: Readings;
  readonly pictures: Pictures;
  readonly reveal: ArchiveReveal;
  readonly previewPool: PreviewBytes;
  readonly innerParts: InnerParts;
  readonly tileDeps: TileDeps;
  /** The pane the page is in. */
  pane(): HTMLElement | undefined;
  /** The page's own hex view, made at first ask. */
  ensureHex(): HexView;
  /** This page is the viewer of the focused pane. */
  focused(): boolean;
  /** The page's own viewer object. */
  viewer(): PaneViewer;
  readonly s: PageState;
  readonly api: ArchiveApi;
}
