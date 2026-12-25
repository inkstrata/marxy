// Close while dirty: one notice, not a modal. Opening another
// document while dirty takes the same path. With two panes the guard is per document:
// the notice names the document being left, sits in the pane that shows it and saves that document;
// quitting asks about each unsaved document in turn; closing a pane asks about its document.
import { flushVersions } from './versions/recorder.ts';
import type { Shell } from '@marxy/shell-api';
import type { DocumentStore } from './document/store.ts';
import { documentName } from './document/untitled.ts';
import { ensureNoticesRegion, noticeLine, notify, placeNotice, removeNotice, SOURCE_HELD_APART } from './notices/index.ts';
import type { SaveResult } from './save.ts';

/** What the guard reads of a pane (pane/index.ts's `Pane<AppPane>`, narrowed). */
export interface GuardPane {
  /** The pane's `section.marxy-pane`: its notices go in its own region. */
  readonly host: HTMLElement;
  /** The pane's view: the open path names it when it asks (`confirmLeaveDocument`). */
  readonly view: { sourceHasUnfoldedEdits(): boolean };
  readonly content: {
    currentPath(): string | null;
    store(): DocumentStore | null;
    /** The store's `dirty`, or Source text typed in this pane and not yet folded into it. */
    hasUnsavedChanges(): boolean;
    /** Source text typed in this pane goes into its store. */
    foldSource(): Promise<void>;
    /** The explicit save (save.ts) through this pane's open path. */
    save(): Promise<SaveResult>;
  };
}

export interface CloseGuardHost {
  readonly shell: Pick<Shell, 'onCloseRequested' | 'confirmClose'>;
  /** The window's panes, left to right. */
  panes(): readonly GuardPane[];
  /** The reader said "without saving" of these: what is kept of their changes goes, now when the window `closes`, else with the store. */
  discarded?(stores: readonly DocumentStore[], closes: boolean): void;
}

/** Stores with unsaved changes held outside the panes: the left section's staged files, which name themselves (left/held.ts). */
let heldOutside: () => readonly DocumentStore[] = () => [];
export function holdOutsidePanes(stores: () => readonly DocumentStore[]): void {
  heldOutside = stores;
}

/** An unsaved document the guard asks about, and the pane its notice goes in. */
export interface DirtyDocument {
  readonly store: DocumentStore;
  readonly path: string;
  readonly name: string;
  readonly pane: GuardPane;
  /** Still unsaved: its store is dirty, or a pane that shows it holds Source text not yet folded in. */
  isDirty(): boolean;
  /** Every pane's Source text for it goes into its store, so the store's `version` covers what is on screen. */
  fold(): Promise<void>;
  /** Every other pane's Source text for it goes into the store, then it is saved through `pane`. */
  save(): Promise<SaveResult>;
  /** Several stores asked about at once (the held files no pane shows): each is answered with the one question. */
  readonly stores?: readonly DocumentStore[];
  /** The question's sentence, where "<name> has changes that are not saved." does not fit. */
  readonly sentence?: string;
}

interface Prompt {
  readonly kind: 'close' | 'open' | 'pane';
  readonly doc: DirtyDocument;
  readonly saveLabel: string;
  readonly discardLabel: string;
  /** Runs once the reader has chosen to go on: after a save, or without one. */
  readonly proceed: () => void | Promise<void>;
  /** Runs when the reader does not go on: Dismiss, a save that did not happen, or the notice going. */
  readonly stop?: () => void;
  /** Something newer was asked for: typed in while the save ran, the document is not asked about again for this one. */
  readonly passed?: () => boolean;
  /** Runs on the discard answer, before `proceed`. */
  readonly discarded?: () => void | Promise<void>;
}

let installed: CloseGuardHost | null = null;
// The one notice on screen, if any. "Up" means still attached: something else (opening a document
// clears every notice) may have removed it, and a stale flag would swallow the next close.
let notice: { readonly line: HTMLElement; readonly prompt: Prompt; readonly stop: () => void } | null = null;

const noticeIsUp = (): boolean => notice !== null && notice.line.isConnected;

/** The document `pane` shows, as the guard asks about it, over every pane that shows its store. */
function documentOf(pane: GuardPane, all: readonly GuardPane[]): DirtyDocument | null {
  const store = pane.content.store();
  const path = pane.content.currentPath();
  if (!store || path === null) return null;
  const showing = (): GuardPane[] => all.filter((p) => p.content.store() === store);
  return {
    store,
    path,
    name: documentName(path) || 'This document',
    pane,
    isDirty: () => store.snapshot().dirty || showing().some((p) => p.content.hasUnsavedChanges()),
    async fold() {
      for (const p of showing()) await p.content.foldSource();
    },
    async save() {
      for (const p of showing()) await p.content.foldSource();
      // A pane still holding Source text the store lacks (held apart from another pane's fold) would
      // lose it to whatever is written: the save, and so the prompt's open or close, stops.
      if (showing().some((p) => p.view.sourceHasUnfoldedEdits())) {
        notify({ kind: 'refused', text: SOURCE_HELD_APART }, { pane: pane.host });
        return 'cancelled';
      }
      return pane.content.save();
    },
  };
}

/**
 * Every unsaved document in the window, once each however many panes show it, left to right. Its pane
 * is the first that holds Source text not yet folded into it, else the first that shows it.
 */
export function dirtyDocuments(panes: readonly GuardPane[]): DirtyDocument[] {
  const out: DirtyDocument[] = [];
  const seen = new Set<DocumentStore>();
  for (const pane of panes) {
    const store = pane.content.store();
    if (!store || seen.has(store)) continue;
    seen.add(store);
    const showing = panes.filter((p) => p.content.store() === store);
    const doc = documentOf(showing.find((p) => p.content.hasUnsavedChanges()) ?? pane, panes);
    if (doc?.isDirty()) out.push(doc);
  }
  return out;
}

/** Every unsaved document of the window: the panes', then the held stores no pane shows, asked about in the first pane. */
function unsavedOf(host: CloseGuardHost): DirtyDocument[] {
  const panes = host.panes();
  const out = dirtyDocuments(panes);
  const first = panes[0];
  if (!first) return out;
  const unseen = heldOutside().filter((store) => !panes.some((p) => p.content.store() === store) && store.snapshot().dirty);
  if (unseen.length === 0) return out;
  // Asked about once, every one of them named: none is in front of the reader to be asked about on its own.
  const names = unseen.map((s) => documentName(s.snapshot().path) || 'a document');
  out.push({
    store: unseen[0]!,
    stores: unseen,
    path: unseen[0]!.snapshot().path,
    name: names.join(', '),
    sentence:
      unseen.length === 1
        ? `${names[0]} has changes that are not saved, and no pane shows it.`
        : `${unseen.length} files no pane shows have changes that are not saved: ${names.join(', ')}.`,
    pane: first,
    isDirty: () => unseen.some((s) => s.snapshot().dirty),
    fold: async () => {},
    async save() {
      let result: SaveResult = 'unchanged';
      for (const s of unseen) {
        if (!s.snapshot().dirty) continue;
        const r = await s.save();
        if (r.result === 'failed') {
          // No pane shows it to say so: the reader is told why, and the window stays open (left/held.ts words it the same).
          const why = r.error instanceof Error ? r.error.message : String(r.error);
          notify({ kind: 'error', text: `${documentName(s.snapshot().path) || 'a document'} could not be saved · ${why}` });
          return 'failed';
        }
        result = 'saved';
      }
      return result;
    },
  });
  return out;
}

/**
 * What `pane` would lose by no longer showing its document: the document, when it is unsaved and no other
 * pane shows it, or when this pane holds Source text not yet in the store. Null when nothing would be lost.
 */
function lostByLeaving(pane: GuardPane, panes: readonly GuardPane[]): DirtyDocument | null {
  if (!pane.content.hasUnsavedChanges()) return null;
  const store = pane.content.store();
  const elsewhere = store !== null && (panes.some((p) => p !== pane && p.content.store() === store) || heldOutside().includes(store));
  const unfolded = pane.view.sourceHasUnfoldedEdits();
  // Shown in another pane, the store stays, edits and all: only text typed here and not folded would go.
  if (elsewhere && !unfolded) return null;
  return documentOf(pane, panes);
}

/**
 * One quit's walk (`installCloseGuard`): the documents the reader chose to close without saving, each at the
 * store `version` it had when they answered (its panes' Source text folded in first). A document edited
 * after its answer, or unsaved only since the walk began, is not answered and is asked about.
 */
interface Walk {
  readonly discarded: Map<DocumentStore, number>;
}

let walk: Walk | null = null;

const unanswered = (w: Walk, doc: DirtyDocument): boolean => (doc.stores ?? [doc.store]).some((s) => w.discarded.get(s) !== s.snapshot().version);

/** The window goes; the look a moment ago chosen is written by the shell's close, within its bound (app.ts, flushingOnExit). */
async function closeWindow(host: CloseGuardHost, answered?: Walk): Promise<void> {
  // Only what the reader answered for. A window closed by asking twice leaves the last document unanswered, and what was kept of it stays.
  if (answered) host.discarded?.([...answered.discarded].flatMap(([s, version]) => (s.snapshot().version === version ? [s] : [])), true);
  await host.shell.confirmClose();
}

export function installCloseGuard(host: CloseGuardHost): () => void {
  if (typeof window === 'undefined' || !host.shell.onCloseRequested) return () => {};
  installed = host;
  walk = null;
  const offClose = host.shell.onCloseRequested(() => {
    const current = walk;
    if (current) {
      // A walk is under way: never a second one. A second close request while the notice up is the last
      // thing left to ask about quits (the reader asked twice); otherwise the walk stays where it is, and a
      // request while a save is writing waits for it.
      if (!noticeIsUp() || notice?.prompt.kind !== 'close') return;
      const shown = notice.prompt.doc.store;
      const panes = host.panes();
      // Source text typed after an answer is not in the store's version yet: it counts as unanswered, and
      // the walk goes on to ask about it once this notice is answered.
      const unfolded = (d: DirtyDocument): boolean =>
        panes.some((p) => p.content.store() === d.store && p.view.sourceHasUnfoldedEdits());
      const rest = unsavedOf(host).filter((d) => d.store !== shown && (unanswered(current, d) || unfolded(d)));
      if (rest.length > 0) return;
      walk = null;
      notice.line.remove();
      void closeWindow(host, current);
      return;
    }
    if (unsavedOf(host).length === 0) {
      void closeWindow(host);
      return;
    }
    const started: Walk = { discarded: new Map() };
    walk = started;
    void askNext(host, started);
  });
  // Only if still this host's: a newer boot's guard is not cleared by the one it replaced.
  return () => {
    offClose();
    if (installed === host) {
      installed = null;
      walk = null;
    }
  };
}

/**
 * The quit's next question, worked out afresh each time from what the panes hold now: the first unsaved
 * document, left to right, that is not answered. None left, the window closes. Saved meanwhile (Mod+S in
 * its pane), a document is not asked about; edited after its answer, it is asked again.
 */
async function askNext(host: CloseGuardHost, current: Walk): Promise<void> {
  // Source text typed in any pane goes into its store, so a store's version covers it.
  for (const pane of host.panes()) await pane.content.foldSource();
  if (walk !== current) return;
  const doc = unsavedOf(host).find((d) => unanswered(current, d));
  if (!doc) {
    walk = null;
    void closeWindow(host, current);
    return;
  }
  showPrompt({
    kind: 'close',
    doc,
    saveLabel: 'Save and close',
    discardLabel: 'Close without saving',
    async discarded() {
      await doc.fold();
      for (const s of doc.stores ?? [doc.store]) current.discarded.set(s, s.snapshot().version);
    },
    proceed: () => askNext(host, current),
    stop: () => {
      if (walk === current) walk = null;
    },
  });
}

/**
 * Opening another document in the pane whose view is `view`, while that pane's document has unsaved
 * changes. Returns true when it has taken over — a notice in that pane, naming its document, offers save,
 * discard or dismiss, and `proceed` runs only on save or discard — and false when nothing would be lost
 * (nothing unsaved, or another pane still shows the document) and the caller opens straight away. `stop`, when given,
 * runs if the reader dismisses the question, the save fails, or the notice goes unanswered; never after `proceed`. `passed`
 * says that the open is no longer the newest: its question is not put up again over the newer one's.
 */
export function confirmLeaveDocument(view: object, proceed: () => void | Promise<void>, stop?: () => void, passed?: () => boolean): boolean {
  const host = installed;
  if (!host) return false;
  const panes = host.panes();
  const pane = panes.find((p) => p.view === view);
  const doc = pane ? lostByLeaving(pane, panes) : null;
  if (!doc) return false;
  showPrompt({ kind: 'open', doc, saveLabel: 'Save and open', discardLabel: 'Open without saving', proceed, stop, passed });
  return true;
}

/**
 * Closing `pane` (`PaneSet.close`). Resolves true when nothing would be lost — the document is clean,
 * or another pane shows it (Source text typed here goes into its store first) — or once the reader has
 * chosen save or discard in the notice in that pane; false when they dismiss it or the save did not happen.
 */
export async function confirmClosePane(pane: GuardPane): Promise<boolean> {
  const host = installed;
  if (!host) return true;
  await pane.content.foldSource();
  const panes = host.panes();
  const doc = lostByLeaving(pane, panes);
  if (!doc) return true;
  return new Promise<boolean>((resolve) => {
    showPrompt({
      kind: 'pane',
      doc,
      saveLabel: 'Save and close',
      discardLabel: 'Close without saving',
      proceed: () => resolve(true),
      stop: () => resolve(false),
    });
  });
}

/**
 * Takes down the question over unsaved edits that closing `pane` put up, if it is still up: the close it held is
 * refused, as by Dismiss. For a close that no longer needs asking (a pane given back by a narrow window, * once the window is wide again).
 */
export function withdrawClosePrompt(pane: GuardPane): void {
  if (noticeIsUp() && notice?.prompt.kind === 'pane' && notice.prompt.doc.pane === pane) notice.stop();
}

/** The pane set as the guard wires it (pane/pane-set.ts's `PaneSet`, narrowed). */
export interface GuardedPaneSet<P extends GuardPane> {
  readonly panes: readonly P[];
  close(pane: P): Promise<boolean>;
  beforeReplace?: (pane: P) => Promise<boolean>;
}

/**
 * Closing a pane asks about its document (`confirmClosePane`) through the set's `beforeReplace`, and a
 * close refused for any reason but the reader's Dismiss says why in that pane. An open into an occupied
 * pane is let through `beforeReplace`: its open path asks in that pane (`confirmLeaveDocument`) and
 * `openIn` resolves at the notice.
 */
export function guardPaneClose<P extends GuardPane & { path(): string | null }>(set: GuardedPaneSet<P>): void {
  const close = set.close.bind(set);
  /** The close under way: `PaneSet.close` asks `beforeReplace` before its first await, so this is it. */
  let closing: { readonly pane: P; asked: Promise<boolean> | null } | null = null;
  set.beforeReplace = (pane) => {
    const ask = closing;
    if (ask?.pane !== pane) return Promise.resolve(true);
    ask.asked = confirmClosePane(pane);
    return ask.asked;
  };
  set.close = async (pane) => {
    const ask: { readonly pane: P; asked: Promise<boolean> | null } = { pane, asked: null };
    closing = ask;
    const pending = close(pane);
    closing = null;
    const closed = await pending;
    const dismissed = ask.asked !== null && !(await ask.asked);
    if (!closed && !dismissed && set.panes.length > 1 && set.panes.includes(pane)) {
      const [left, right] = set.panes as readonly [P, P];
      const reason =
        pane === left && right.path() === null
          ? 'the other pane has no document to take its place.'
          : pane === left && right.view.sourceHasUnfoldedEdits()
            ? "the text typed in the other pane's Source could not be kept."
            : "the other pane's document could not be shown in its place.";
      showCloseRefused(pane, reason);
    }
    return closed;
  };
}

/** Why a pane the reader asked to close is still there, said in that pane. */
export function showCloseRefused(pane: Pick<GuardPane, 'host'>, reason: string): void {
  placeNotice(ensureNoticesRegion(pane.host), noticeLine({ kind: 'refused', text: `This pane stays open: ${reason}` }));
}

function showPrompt(prompt: Prompt): void {
  if (noticeIsUp()) {
    notice?.line.remove();
    notice?.stop();
  }
  notice = null;
  const { doc } = prompt;
  let settled = false;
  // A close waiting on the notice is refused, not left waiting, if the notice goes without an answer (an
  // open in its pane clears the region, another prompt replaces it).
  const watch = new MutationObserver(() => {
    if (!line.isConnected) stop();
  });
  const answered = (): void => {
    settled = true;
    watch.disconnect();
    removeNotice(line);
  };
  function stop(): void {
    if (settled) return;
    answered();
    prompt.stop?.();
  }

  // A decision: it stays until answered, takes focus on its first button, and is answered from the keyboard.
  // Dismiss, and Esc on it, stop the action (`stop`), as the button always has.
  const line = noticeLine({
    kind: 'decision',
    text: doc.sentence ?? `${doc.name} has changes that are not saved.`,
    onDismiss: stop,
    actions: [
      {
        label: prompt.saveLabel,
        onClick: () => {
          answered();
          void (async () => {
            const result = await doc.save();
            if (result !== 'saved' && result !== 'unchanged') {
              prompt.stop?.();
              return;
            }
            // The reader kept editing while the save ran: what they see is not what reached disk, and going on
            // would drop it. Ask again, but not for an open since asked past: the newer one has asked, or was answered.
            if (doc.isDirty()) {
              if (prompt.passed?.()) prompt.stop?.();
              else showPrompt(prompt);
            } else {
              // Local versions: the copies queued for this document finish (at most a moment) before the window goes on.
              await flushVersions();
              await prompt.proceed();
            }
          })();
        },
      },
      {
        label: prompt.discardLabel,
        onClick: () => {
          answered();
          void (async () => {
            await prompt.discarded?.();
            if (prompt.kind !== 'close') installed?.discarded?.(doc.stores ?? [doc.store], false);
            await prompt.proceed();
          })();
        },
      },
    ],
  });

  placeNotice(ensureNoticesRegion(doc.pane.host), line);
  notice = { line, prompt, stop };
  if (prompt.stop) watch.observe(document.documentElement, { childList: true, subtree: true });
}
