// The one mutable state of an open path, shared by its modules. They read it through `c.state` at call time and never
// copy a changing field out of it; the object is made by `createOpenPath`, never module state, so a second app
// instance in one page starts clean.
import type { DetectResult, KindRule } from '@marxy/core';
import type { KindsEnvelope } from '@marxy/core/src/kind/show-as.ts';
import type { AppShell, OpenDocumentState } from '../app.ts';
import type { ReadingPersistence } from '../position/reading-persistence.ts';
import type { IndexService } from '../index/service.ts';
import type { AppConfig } from '../theme/app-config.ts';
import type { TrustController } from '../trust/controller.ts';
import type { LaunchMeasure } from '../startup/measure.ts';
import type { RenderedView } from '../view/rendered-view.ts';
import type { PaneViewer, ViewerPlace } from '../viewers/types.ts';
import type { DocumentWatch } from './live-reload.ts';
import type { DocumentStore } from './store.ts';
import type { createBoot } from './open-boot.ts';
import type { createFinish } from './open-finish.ts';
import type { createKind } from './open-kind.ts';
import type { createParsing } from './open-parse.ts';
import type { createReading } from './open-read.ts';
import type { createSaving } from './open-save.ts';
import type { createStores } from './open-store.ts';
import type { createViewers } from './open-viewer.ts';
import type { OpenPathDeps, OpenOptions } from './open.ts';
import type { GlanceOpen } from './open-glance.ts';

/** A file's size and times: what says it may have changed. */
export type FileStamp = { size: number; mtimeMs: number; createdMs?: number };
export const sameStamp = (a: FileStamp, b: FileStamp): boolean => a.size === b.size && a.mtimeMs === b.mtimeMs && a.createdMs === b.createdMs;

/** What the reader decided about kinds, read as a file opens: the `[[kind]]` rules and `kinds.json`. */
export interface KindInputs {
  readonly rules: readonly KindRule[];
  readonly choices: KindsEnvelope;
}

/** Released once: a promise for a mount's `start`, and the call that settles it. */
export function gate(): { readonly promise: Promise<void>; release(): void } {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
}

export interface OpenState {
  /**
   * The open document: its path, its bytes and the bytes on disk, its parse and its history.
   * Every change to them is one of the store's transitions, and the page follows them through the
   * view's subscription.
   */
  current: DocumentStore | null;
  /** A file shown by a viewer with no store: its path, while it is the pane's. */
  viewing: string | null;
  /** The watch on the folder of the file a viewer shows: a page with no store has no store's watch. */
  viewerWatch: { close(): void } | null;
  /** Where the reader was in a viewer whose file was renamed on disk, for the page opened at its new name. */
  carriedPlace: ViewerPlace | undefined;
  closed: boolean;
  /**
   * The opens asked for so far, and the number of the open that is running (0 when none can be given up). An open stops at
   * its next slice once a newer one was asked for: the reader has moved on, and the newer open waits on its queue place.
   */
  asked: number;
  /** Every open asked for, counted when it is asked: one still waiting for the reader's answer over unsaved edits has no number in `asked` yet. */
  requests: number;
  /**
   * The questions over the document's unsaved edits that an open is waiting on (`ask`, open.ts). One is on screen at most; one
   * already answered counts until its save is over. `askedAt`: what `requests` was when the last of them was asked.
   */
  asking: number;
  askedAt: number;
  running: number;
  /** The save under way and its store: an open asked for meanwhile waits until it is `over`, and asks only if edits are still unsaved then. */
  saving: { readonly store: DocumentStore; readonly over: Promise<void> } | null;
  /** Ends the hold on mode presses (`beginOpen`): run as the page of the open in hand goes in, and when that open ends. */
  pageIn: (() => void) | null;
  /**
   * The file's size and times as the open's read began, and for which file: the watch compares them with the file's
   * when it starts, so a change made while the page was being made is not missed.
   */
  readStamp: { file: string; stat: Promise<FileStamp | null> } | null;
  /** The open in hand is a glance (`OpenOptions.glance`): read on rest, read-only, outside the registry, watched and remembered by no one. */
  glance: GlanceOpen | null;
  /**
   * The store whose open finished with its folder watched: a repeat open of its file has nothing to read unless the file's
   * size or times moved since `settledStamp`, and then reads it through `settledWatch`.
   */
  settled: DocumentStore | null;
  settledStamp: FileStamp | null;
  settledWatch: DocumentWatch | null;
  /** The file the open in hand has already told the shell the reader opened (`files/spelling.ts`). */
  marked: string | null;
  /** What the open that ran last opened: the path asked for as the disk spells it. */
  openedAs: string | null;
  /** The open that ran last was stopped for a newer one. */
  gaveUp: boolean;
  /** What the open scratch document is called in the window title, if it was given a name. */
  scratchLabel: string | undefined;
  /** The folder the open scratch document's Save As opens in, if it was made for one. */
  scratchSaveIn: string | undefined;
  /** `onDocumentChange` subscribers: each moves its subscription to a newly opened store, or to none for a viewer. */
  readonly followers: Set<(next: DocumentStore | null) => void>;
  /** The byte the open in progress lands on (an `at`, or the stored place), read before anything re-notes it. */
  landing: number | undefined;
  /** The open in progress was read in slices: its later stages give the frame back too. */
  openedInSlices: boolean;
  /** The launch document's walk, so `ready` (and a harness quit) follows its `index_loaded` mark. */
  indexing: Promise<void>;
  /** The open document's kind and reasons, decided in `readAndShow` and not again until it is opened again. */
  detected: DetectResult | null;
  /** The matching `[[kind]]` rule's `read` for the file being opened, decided with its kind. */
  ruleRead: boolean | undefined;
  /** Whether the open document opened in Source: its rule's `read`, else its kind's default mode (`modeOfOpen`). */
  openedInSource: boolean;
  /** The launch's kind when kinds.json was still being read as the page was first written: settled once it is decided again. */
  launchRedecide: Promise<void> | null;
  /** Whether the document this open replaces may be kept warm: not when its file was renamed on disk, which is not a tab left. */
  keepLeaving: boolean;
  /** The warm store this open took from the registry and has not yet made the pane's own: let go again if the open fails. */
  claimedOpen: DocumentStore | null;
  /**
   * What the document this open replaces held when the open began, or when the reader last answered for it: its store, that
   * store's version and writes, and for each view over it the Source text it held and whether that text was unfolded. Text typed since is
   * what the open's landing would tear down unasked: see `typedSinceAsked`.
   */
  typedBase: { store: DocumentStore | null; version: number; writes: number; views: Map<RenderedView, SourceHeld> } | null;
}

/** What one view's Source held at a moment: its editor's document (an immutable value, compared by identity) and whether it was unfolded. */
export interface SourceHeld {
  readonly doc: unknown;
  readonly unfolded: boolean;
}

export const sourceHeld = (view: RenderedView): SourceHeld => ({ doc: view.sourceDoc(), unfolded: view.sourceHasUnfoldedEdits() });

/** Thrown at an open's landing when the document it would replace was typed in since the open began: nothing is replaced. */
export class TypedDuringOpen extends Error {
  constructor() {
    super('the open document was typed in while another file was read');
    this.name = 'TypedDuringOpen';
  }
}

export function createOpenState(): OpenState {
  return {
    current: null,
    viewing: null,
    viewerWatch: null,
    carriedPlace: undefined,
    closed: false,
    asked: 0,
    requests: 0,
    asking: 0,
    askedAt: 0,
    running: 0,
    saving: null,
    pageIn: null,
    readStamp: null,
    glance: null,
    settled: null,
    settledStamp: null,
    settledWatch: null,
    marked: null,
    openedAs: null,
    gaveUp: false,
    scratchLabel: undefined,
    scratchSaveIn: undefined,
    followers: new Set(),
    landing: undefined,
    openedInSlices: false,
    indexing: Promise.resolve(),
    detected: null,
    ruleRead: undefined,
    openedInSource: false,
    launchRedecide: null,
    keepLeaving: true,
    claimedOpen: null,
    typedBase: null,
  };
}

/**
 * What every module of an open path shares: the deps, the state, the view's queue and the other modules. A module's
 * functions are reached as `c.<module>.<name>` at call time, so the modules may call one another in a cycle.
 */
export interface OpenCtx {
  readonly deps: OpenPathDeps;
  readonly shell: AppShell;
  readonly view: RenderedView;
  readonly persistence: ReadingPersistence;
  readonly index: IndexService;
  readonly trust: TrustController;
  readonly measure: LaunchMeasure;
  readonly config: AppConfig;
  readonly watches: OpenPathDeps['watches'];
  readonly doc: HTMLElement;
  readonly state: OpenState;
  serially<T>(fn: () => Promise<T>): Promise<T>;
  ownsTitle(): boolean;
  currentPath(): string | null;
  paneHostOf(): HTMLElement;
  viewsOf(store: DocumentStore): readonly RenderedView[];
  /** An open stops at its next slice once a newer one was asked for. */
  newerAsked(): boolean;
  kind: ReturnType<typeof createKind>;
  store: ReturnType<typeof createStores>;
  save: ReturnType<typeof createSaving>;
  read: ReturnType<typeof createReading>;
  parse: ReturnType<typeof createParsing>;
  viewer: ReturnType<typeof createViewers>;
  finish: ReturnType<typeof createFinish>;
  boot: ReturnType<typeof createBoot>;
  open: { openReplacing(file: string, at?: number, scratch?: OpenOptions['scratch'], again?: boolean, keep?: boolean): Promise<boolean> };
}

export type { PaneViewer, OpenDocumentState };
