// Keeps the changes of each open document that are not saved, so that a crash does not take them: it follows the stores the
// panes show, as the version recorder does, and writes a draft (record.ts) on the shelf (shelf.ts) a second after the last
// change, every five seconds while they do not stop, and at once when the window is left. It never writes to the reader's
// file, and a key costs it one look at a clock.
//
// What it keeps is what Marxy would ask about if the window were closed (unsaved.ts): the store's changes, and what a view
// holds typed that the store has not been given. A draft is emptied when nothing is unsaved any more (a save, an undo back
// to what is on disk) or when the reader said "without saving". A store that closes in any other way leaves its draft where
// it is: from then on it is the offer's (offer.ts), which lists it, empties it when asked, and asks about it at the next start.
//
// With keeping off nothing is written. A draft that went back into its document stays as it was, though, until the document is
// saved or closed without saving: an undo does not empty it.
//
// A draft is the changes over the file's bytes. It is the whole text in two cases: a document with no file, and a file that is
// no longer the one the changes were made on (another program wrote it, or it is gone), whose old bytes are nowhere else.
import { createBuffer, fileTypeFor, foldText } from '@marxy/core';
import { storeUnder } from '../document/entries.ts';
import { isGlanceStore } from '../document/open-glance.ts';
import type { DocumentSnapshot, DocumentStore, Transition } from '../document/store.ts';
import { documentName, isUntitled, versionOf } from '../document/untitled.ts';
import { notify } from '../notices/index.ts';
import { plainReason } from '../theme/reader-config.ts';
import { onWritten } from '../theme/written.ts';
import { readKeepSettings } from '../versions/recorder.ts';
import { deniedByReader } from '../versions/store.ts';
import { asOne, between, givesDisk, lengthOver, NOTHING, over, thenAll, typedBytes, wholeCharacters, type Patch, type Splice, type TypedText } from './patch.ts';
import { decodeDraft, digestOf, encodeDraft, isDigestOf, keptPlaces, wholeOf, type Digest, type Draft } from './record.ts';
import { createShelf, type Shelf, type ShelfShell, type Slot } from './shelf.ts';

/** After the last change; and while changes keep coming. */
export const PAUSE_MS = 1000;
export const BURST_MS = 5000;
/** The next write waits this many times as long as the last one took. */
const REST = 20;
/** The most typed in one document that is kept: what Undo holds too. */
export const DRAFT_BYTES = 16 * 1024 * 1024;
/** How long a save waits for its stamp. Without it the worst is a question at the next start that need not be asked. */
const STAMP_MS = 1000;

const NO_BYTES = new Uint8Array(0);

/** What the keeper reads of a pane's view. */
export interface KeeperView {
  store(): DocumentStore | null;
  /** What it holds typed and not in its store; with `of`, what it held typed over those bytes just before they were folded in. */
  typed(of?: Uint8Array): TypedText | null;
  sourceHasUnfoldedEdits(): boolean;
  /** Its Source text and its store went different ways, and neither is written over the other. */
  sourceHeldApart(): boolean;
}

export interface KeeperPane {
  readonly view: KeeperView;
  readonly content: { onDocumentChange(cb: () => void): () => void };
}

export interface KeeperDeps {
  readonly shell: ShelfShell & {
    readHead(path: string, maxBytes: number): Promise<Uint8Array>;
    configPaths(): Promise<{ config: string; data: string }>;
  };
  readonly panes: { readonly panes: readonly KeeperPane[]; onSplit(cb: (main: HTMLElement) => () => void): void };
  /** The folder the index walks for a path, for the reader's deny globs. */
  readonly rootFor?: (path: string) => Promise<string>;
  /** The documents with changes that no pane shows (a replace across files leaves them so), and word of a change to which they are. */
  readonly held?: { stores(): readonly DocumentStore[]; onChange(cb: () => void): () => void };
  /** What the document with no file at `path` was called, and the folder its Save as opens in. */
  readonly scratch?: (path: string) => ScratchNames | undefined;
  /** Resolves once the launch's first text is up; nothing is read or written before it. */
  readonly ready: Promise<unknown>;
  readonly say?: (text: string) => void;
  /** The window, for its blur and the page being hidden; none in a test without one. */
  readonly window?: Window;
  readonly pauses?: { readonly pause: number; readonly burst: number; readonly rest?: number };
}

export interface ScratchNames {
  readonly label?: string;
  readonly saveIn?: string;
  /** The name of the file it is the reader's version of (`versionOf`, document/untitled.ts). */
  readonly file?: string;
}

/** Why a document's changes are not kept. */
export type NotKept =
  | 'off'
  /** Off too, but for what went back into it from an earlier start: that stays kept as it was. */
  | 'back'
  | 'secret'
  | 'denied'
  | 'large'
  | 'full';

export interface Keeper {
  readonly shelf: Shelf;
  /** This start's mark in the drafts it writes. */
  readonly run: string;
  /** Why the changes `store` has now are not kept; null when they are, or when it has none. */
  whyNot(store: DocumentStore): Promise<NotKept | null>;
  /** `cb` when a document's changes find no room on the shelf, or room again. */
  onRoom(cb: () => void): () => void;
  /** `cb` with a draft that stays on the shelf and that no open document holds any more. The keeper does nothing with it after. */
  onUnheld(cb: (slot: Slot) => void): () => void;
  /** The reader has turned keeping off. */
  isOff(): Promise<boolean>;
  /** The reader turned keeping off just now, in Settings: what is kept of the open documents goes, that of an earlier start among it. */
  turnedOff(): void;
  /** Something was typed in `view`. Called on every key: it looks at the clock and nothing else. */
  typed(view: KeeperView): void;
  /** `view` is about to let go of its document, and still holds what was typed in it. */
  leaving(view: KeeperView): void;
  /** The file of `store` is not the one it was read from any more, and its changes stay: what is kept of them is the whole text from here on. */
  adrift(store: DocumentStore): void;
  /** `StoreIo.beforeSave`: `bytes` are about to be written to the file of the store that holds them. */
  beforeSave(bytes: Uint8Array): Promise<void>;
  /** The reader answered "without saving". The drafts go when the store closes, or now when the window is `closing`. */
  discarded(stores: readonly DocumentStore[], closing: boolean): void;
  /**
   * The changes of a draft from an earlier start go back into `store`, as one step, and the draft is the document's own again.
   * `changed`: the document has changes already, and nothing was done. `moved`: its bytes are not the ones the draft was made on.
   */
  putBack(store: DocumentStore, slot: Slot, draft: Draft): Promise<'done' | 'changed' | 'moved'>;
  /** The whole text of a draft from an earlier start goes into `store`, a new document that is still empty, and the draft is that document's. */
  adopt(store: DocumentStore, slot: Slot, text: Uint8Array): Promise<boolean>;
  /** Writes what is waiting to be written; resolves when nothing is left to do. */
  flush(): Promise<void>;
  /** Stops following. What is on the shelf stays there. */
  stop(): void;
}

/** One draft of a document, wherever it is on the shelf now. */
interface Kept {
  slot: Slot | null;
  /** An earlier start's, gone back into its document and not saved or let go since: turned off by hand, keeping leaves it. */
  back: boolean;
}

interface Doc {
  readonly store: DocumentStore;
  snap: DocumentSnapshot;
  /** The store's own changes over `snap.disk`. */
  places: Patch;
  /** The document's draft: the store's changes and what is typed over them. */
  main: Kept;
  /** Source text held apart from the store: a draft of its own for each view that holds some. */
  readonly apart: Map<KeeperView, Kept>;
  /** Something changed since the last look. `first` and `last`: when, of the changes since then. */
  changed: boolean;
  first: number;
  last: number;
  /** No write before this. */
  rest: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  discarded: boolean;
  /** Its changes went with the window, "without saving": nothing of it is written any more, whatever is still under way. */
  thrown: boolean;
  /** The last write found no room: 99 documents, or 64 MB. */
  full: boolean;
  /** The bytes last handed to a save, which may be under way, have failed or be done. */
  saving: Uint8Array | null;
  /** Whether anything was unsaved when its last view let go; null while one shows it, or since a change. */
  leftUnsaved: boolean | null;
  /** The bytes its changes are over are not the file's any more. */
  adrift: boolean;
  /** The places of a draft being put back, until the store has them. */
  adopting: Patch | null;
  /** One step at a time for each document, in order; `steps` of them are not done. */
  chain: Promise<void>;
  steps: number;
}

/** A document as it is at one moment: what every draft of it should hold. */
interface Look {
  readonly path: string;
  /** What it is called to the reader. */
  readonly name: string;
  readonly scratch: ScratchNames | null;
  readonly adrift: boolean;
  readonly disk: Uint8Array;
  /** The document's draft as it was then: a draft put back meanwhile is another, and not written over from an older look. */
  readonly main: Kept;
  readonly drafts: readonly { readonly view: KeeperView | null; readonly places: Patch }[];
  /** Text in a view that could not be placed: nothing is emptied on the strength of this look. */
  readonly unsure: boolean;
  /** The bytes a save was handed, when the document's draft gives exactly those: it holds nothing that save does not write. */
  readonly saving: Uint8Array | null;
}

export function createKeeper(deps: KeeperDeps): Keeper {
  const { shell, panes } = deps;
  const pauses: NonNullable<KeeperDeps['pauses']> = deps.pauses ?? { pause: PAUSE_MS, burst: BURST_MS };
  const say = deps.say ?? ((text: string) => void notify({ kind: 'error', text }));
  const run = crypto.randomUUID().slice(0, 8);
  const shelf = createShelf(shell, async () => (await shell.configPaths()).data);
  const docs = new Map<DocumentStore, Doc>();
  /** Steps of documents that have closed. */
  const closing = new Set<Promise<void>>();
  /** The store's changes at each version of its bytes, for a view whose text is over an older one. */
  const placesAt = new WeakMap<Uint8Array, { readonly disk: Uint8Array; readonly places: Patch }>();
  const digests = new WeakMap<Uint8Array, Promise<Digest>>();
  const life = new AbortController();
  const roomHeard = new Set<() => void>();
  const unheldHeard = new Set<(slot: Slot) => void>();
  let stopped = false;
  let isReady = false;
  void Promise.resolve(deps.ready).then(() => (isReady = true), () => undefined);
  /** Documents whose last write failed. The first is said; the others are quiet until each of them is kept, or has nothing to keep. */
  const failing = new Set<Doc>();
  /** Documents whose changes are too large to keep, said once for each. */
  const saidLarge = new WeakSet<DocumentStore>();

  /** The SHA-256 of a version of the file, worked out once however many drafts are made over it. */
  const digest = (bytes: Uint8Array): Promise<Digest> => {
    let d = digests.get(bytes);
    if (!d) digests.set(bytes, (d = digestOf(bytes)));
    return d;
  };

  const viewsOf = (store: DocumentStore): KeeperView[] => panes.panes.map((p) => p.view).filter((v) => v.store() === store);

  // ---- what is unsaved ----------------------------------------------------------------------------------------------

  function lookAt(doc: Doc): Look {
    const { snap } = doc;
    const disk = snap.disk ?? NO_BYTES;
    const scratch = isUntitled(snap.path) ? (deps.scratch?.(snap.path) ?? {}) : null;
    /** Nothing to give back: the file's own bytes, or a document with no file and no text. */
    const empty = (places: Patch): boolean => givesDisk(places, disk) || (scratch !== null && lengthOver(places, disk) === 0);
    const drafts: { view: KeeperView | null; places: Patch }[] = [{ view: null, places: doc.places }];
    let unsure = false;
    let taken = false;
    for (const view of viewsOf(doc.store)) {
      const typed = view.typed();
      if (typed === null) {
        // It says it holds something and not what.
        unsure ||= view.sourceHasUnfoldedEdits();
        continue;
      }
      if (typed.splices.length === 0) continue;
      if (typed.over.bytes === snap.buffer.bytes && !taken) {
        taken = true;
        drafts[0] = { view: null, places: thenAll(doc.places, disk, typed.splices) };
        continue;
      }
      // Two panes hold different text of one file: neither is written over the other.
      const was = placesAt.get(typed.over.bytes);
      if (was !== undefined && was.disk === disk) drafts.push({ view, places: thenAll(was.places, disk, typed.splices) });
      else if (typed.text !== null) {
        // A save has moved the file under it: its whole text over the new bytes. Rare, and the one time the file is read whole.
        const fold = foldText(createBuffer(snap.path, disk), typed.text());
        drafts.push({ view, places: fold === null ? NOTHING : [{ from: fold.range.start, to: fold.range.end, text: fold.replacement }] });
      } else unsure = true;
    }
    return {
      path: snap.path,
      name: scratch?.label ?? documentName(snap.path),
      scratch,
      adrift: doc.adrift,
      disk,
      main: doc.main,
      drafts: drafts.map((d) => (empty(d.places) ? { ...d, places: NOTHING } : d)),
      unsure,
      saving: !taken && !unsure && doc.saving === snap.buffer.bytes ? doc.saving : null,
    };
  }

  const unsaved = (look: Look): boolean => look.unsure || look.drafts.some((d) => d.places.length > 0);

  /** A view's text is over bytes the store has just left, and it is about to be given the new ones: not yet a text of its own. */
  const followsSoon = (doc: Doc): boolean =>
    viewsOf(doc.store).some((view) => {
      const typed = view.typed();
      return typed !== null && typed.splices.length > 0 && typed.over.bytes !== doc.snap.buffer.bytes && !view.sourceHeldApart();
    });

  /** Why the changes `look` saw are not kept, from the files as they are now: an edit to either counts at the next write. */
  async function notKept(look: Look): Promise<'off' | 'secret' | 'denied' | null> {
    const { scratch } = look;
    const { config, denyGlobs } = await readKeepSettings(shell);
    if (config?.keepUnsaved === false) return 'off';
    // The list that keeps them out of search: a password typed there is not written in a second place. A document made from
    // such a file (an earlier copy, a comparison) is called after it.
    if (scratch !== null && (scratch.label ?? '').split(/[\s,]+/).some((word) => fileTypeFor(word).secret)) return 'secret'; // scale: a title
    // The reader's version of a file is held to what holds for the file it was typed in.
    const version = versionOf(look.path);
    if (scratch !== null && version === null) return null;
    const path = version === null ? look.path : `${(scratch?.saveIn ?? '').replace(/\/+$/, '')}/${version}`;
    if (fileTypeFor(path).secret) return 'secret';
    if (denyGlobs.length === 0) return null;
    const root = deps.rootFor ? await deps.rootFor(path).catch(() => null) : null;
    return deniedByReader(path, { denyGlobs, root }) === null ? null : 'denied';
  }

  /** What a draft of `places` holds as text is past what is kept: all of a document with no file, else what was typed. */
  const tooLarge = ({ scratch, disk }: Look, places: Patch): boolean => (scratch ? lengthOver(places, disk) : typedBytes(places)) > DRAFT_BYTES;

  // ---- the drafts' files --------------------------------------------------------------------------------------------

  /** Not kept: due again at once for whatever writes next, the next change, the window left or closed. */
  function failed(doc: Doc, name: string, why: string): void {
    if (doc.thrown) return;
    if (!doc.changed) doc.first = doc.last = performance.now();
    doc.changed = true;
    const said = failing.size > 0;
    failing.add(doc);
    if (said) return;
    say(`Marxy could not keep your unsaved changes to ${name} · ${why} · they are still here, and Save works as before`);
  }

  async function write(doc: Doc, kept: Kept, look: Look, places: Patch): Promise<void> {
    // A stamped draft is emptied unasked when the file turns out to be those bytes: only the one that gives them may carry it.
    const saving = kept === look.main ? look.saving : null;
    const { disk, name, scratch } = look;
    const length = lengthOver(places, disk);
    if (tooLarge(look, places)) {
      if (!saidLarge.has(doc.store)) {
        saidLarge.add(doc.store);
        say(`Your unsaved changes to ${name} are more than 16 MB, too much to keep in case of a crash · they are still here, and Save works as before`);
      }
      return;
    }
    const began = performance.now();
    const time = new Date().toISOString();
    const encoded = async (whole: boolean): Promise<Uint8Array> => {
      if (scratch) return encodeDraft({ path: look.path, time, run, over: null, places: keptPlaces([{ from: 0, to: 0, text: over(places, disk) }], NO_BYTES), saving: null, ...scratch });
      const shown = whole ? [{ from: 0, to: disk.length, text: over(places, disk) }] : places;
      return encodeDraft({ path: look.path, time, run, over: await digest(disk), places: keptPlaces(shown, disk), saving: saving === null ? null : await digest(saving) });
    };
    try {
      // Whole when the file's old bytes are nowhere else, if there is room for that; what was typed is kept either way.
      const whole = look.adrift && length > 0 && length <= DRAFT_BYTES;
      let put = await shelf.put(kept.slot, await encoded(whole));
      if (whole && put.result === 'full') put = await shelf.put(kept.slot, await encoded(false));
      if (doc.full !== (put.result === 'full')) {
        doc.full = !doc.full;
        for (const cb of [...roomHeard]) cb();
      }
      if (put.result === 'kept') {
        kept.slot = put.slot;
        failing.delete(doc);
      } else if (put.result === 'full') failed(doc, name, 'there is no room for more: 99 documents, or 64 MB');
      else failed(doc, name, plainReason(put.error, look.path));
    } catch (error) {
      failed(doc, name, plainReason(error, look.path));
    }
    const took = performance.now() - began;
    doc.rest = performance.now() + took * (pauses.rest ?? REST);
  }

  async function empty(doc: Doc, kept: Kept): Promise<void> {
    if (kept.slot === null) return;
    const done = await shelf.empty(kept.slot);
    // Not emptied: tried again with the next change, or as the window closes.
    if (done.result === 'failed') return void (doc.changed = true);
    kept.slot = null;
    kept.back = false;
  }

  /** Its document has let go of it. What it still holds on the shelf is handed on, once. */
  function unheld(kept: Kept | undefined): void {
    if (!kept || kept.slot === null) return;
    const { slot } = kept;
    kept.slot = null;
    kept.back = false;
    for (const cb of [...unheldHeard]) cb(slot);
  }

  const isOff = async (): Promise<boolean> => (await readKeepSettings(shell)).config?.keepUnsaved === false;

  /** Whether `kept` is to stay as it is, neither written nor emptied. Rejects when the settings cannot be read, and then it stays too. */
  const stays = async (kept: Kept): Promise<boolean> => kept.back && (await isOff());

  /** The file is called `path` now: a draft that stays as it is says so, and nothing else in it is another. */
  async function carry(kept: Kept, path: string): Promise<void> {
    if (kept.slot === null || !(await stays(kept))) return;
    const read = await decodeDraft(kept.slot.bytes);
    if (read.result !== 'ok' || read.draft.over === null) return;
    const put = await shelf.rewrite(kept.slot, await encodeDraft({ ...read.draft, path }));
    // Refused, it says the old name, and is offered as a page.
    if (put.result === 'kept') kept.slot = put.slot;
  }

  const emptyAll = async (doc: Doc): Promise<void> => {
    for (const kept of [doc.main, ...doc.apart.values()]) await empty(doc, kept);
  };

  /** Whether the shelf holds anything of the document, or may once what is under way is done. */
  const holds = (doc: Doc): boolean => doc.main.slot !== null || doc.apart.size > 0 || doc.changed || doc.steps > 0;

  /** Makes the shelf hold what `look` saw. */
  async function settle(doc: Doc, look: Look): Promise<void> {
    await deps.ready;
    if (doc.thrown) {
      failing.delete(doc);
      return emptyAll(doc);
    }
    let why: NotKept | null;
    try {
      why = await notKept(look);
    } catch (error) {
      return failed(doc, look.name, plainReason(error, look.path));
    }
    if (why !== null || !unsaved(look)) failing.delete(doc);
    const views = viewsOf(doc.store);
    for (const { view, places } of look.drafts) {
      let kept = view === null ? look.main : doc.apart.get(view);
      if (places.length > 0 && why === null) {
        if (!kept) doc.apart.set(view!, (kept = { slot: null, back: false }));
        await write(doc, kept, look, places);
        continue;
      }
      // Off, an undo does not empty what went back either: Redo gives the text again, and nothing would write it.
      if (!kept || (kept.back && why === 'off')) continue;
      if ((places.length === 0 && !look.unsure) || why === 'off') await empty(doc, kept);
    }
    if (look.unsure) return;
    // A view's text that was held apart and is not any more is the store's own again; one whose view has gone stays.
    for (const [view, kept] of [...doc.apart]) {
      if (look.drafts.some((d) => d.view === view)) continue;
      if (views.includes(view) || doc.discarded) await empty(doc, kept);
      // Not wanted here any more, emptied or not.
      unheld(kept);
      doc.apart.delete(view);
    }
  }

  // ---- when ---------------------------------------------------------------------------------------------------------

  const step = (doc: Doc, job: () => Promise<void>): Promise<void> => {
    doc.steps++;
    doc.chain = doc.chain
      .then(job)
      .catch((e: unknown) => console.warn(`marxy: unsaved changes: ${String(e)}`))
      .finally(() => doc.steps--);
    return doc.chain;
  };

  const due = (doc: Doc): number => Math.max(Math.min(doc.last + pauses.pause, doc.first + pauses.burst), doc.rest);

  function arm(doc: Doc, at: number): void {
    if (doc.timer === undefined && !stopped) doc.timer = setTimeout(() => ring(doc), Math.max(0, at - performance.now()));
  }

  function ring(doc: Doc): void {
    doc.timer = undefined;
    if (!doc.changed || stopped) return;
    const at = due(doc);
    if (at > performance.now()) return arm(doc, at);
    if (followsSoon(doc)) {
      doc.last = performance.now();
      doc.first = Infinity;
      return arm(doc, due(doc));
    }
    void now(doc);
  }

  /** Looks and writes, whatever the clock says. */
  function now(doc: Doc): Promise<void> {
    clearTimeout(doc.timer);
    doc.timer = undefined;
    doc.changed = false;
    const look = lookAt(doc);
    return step(doc, () => settle(doc, look));
  }

  /** Something changed: written after the pause, or `at once`, a moment later, when the views have followed the store. */
  function touch(doc: Doc, atOnce = false): void {
    const t = performance.now();
    if (!doc.changed) doc.first = t;
    doc.changed = true;
    doc.last = t;
    if (!atOnce) return arm(doc, due(doc));
    doc.last = doc.first = -Infinity;
    clearTimeout(doc.timer);
    doc.timer = undefined;
    arm(doc, doc.rest);
  }

  // ---- the stores ---------------------------------------------------------------------------------------------------

  /** The splices of a transition over the bytes before it. */
  function splicesOf(doc: Doc, before: DocumentSnapshot, snap: DocumentSnapshot, change: Transition): readonly Splice[] {
    if (change.kind === 'undo') return [{ start: change.edit.range.start, end: change.edit.range.start + change.edit.after.length, text: change.edit.before }];
    if (change.kind !== 'apply' && change.kind !== 'commitSource' && change.kind !== 'redo') return [];
    const { edit } = change;
    if (change.kind === 'commitSource') {
      // A fold is one stretch from its first change to its last. The view knows the places, when they give what the fold did.
      for (const view of viewsOf(doc.store)) {
        const typed = view.typed(before.buffer.bytes);
        if (typed === null || typed.splices.length < 2) continue;
        const places = thenAll(NOTHING, before.buffer.bytes, typed.splices);
        if (sameBytes(over(places, before.buffer.bytes), snap.buffer.bytes)) return typed.splices;
      }
    }
    return [{ start: edit.range.start, end: edit.range.start + edit.before.length, text: edit.after }];
  }

  function placesAfter(doc: Doc, before: DocumentSnapshot, snap: DocumentSnapshot, change: Transition): Patch {
    if (!snap.dirty) return NOTHING;
    const disk = snap.disk ?? NO_BYTES;
    if (doc.adopting !== null && change.kind === 'apply' && sameBytes(over(doc.adopting, disk), snap.buffer.bytes)) return doc.adopting;
    if (snap.disk !== before.disk) return between(disk, snap.buffer.bytes);
    const places = thenAll(doc.places, disk, splicesOf(doc, before, snap, change));
    if (lengthOver(places, disk) === snap.buffer.bytes.length) return places;
    console.error('marxy: the places of the unsaved changes did not follow a change; read again from the bytes');
    return between(disk, snap.buffer.bytes);
  }

  function follow(doc: Doc, snap: DocumentSnapshot, change: Transition): void {
    const before = doc.snap;
    if (change.kind === 'close') return closed(doc);
    doc.snap = snap;
    doc.places = placesAfter(doc, before, snap, change);
    if (snap.disk !== null) placesAt.set(snap.buffer.bytes, { disk: snap.disk, places: doc.places });
    // Folding in what was typed before the answer is not a change since it.
    if (change.kind !== 'commitSource' && change.kind !== 'save') doc.discarded = doc.thrown = false;
    doc.leftUnsaved = null;
    // In the file now, or let go for the version on disk.
    if (before.dirty && (change.kind === 'save' || change.kind === 'reload')) doc.main.back = false;
    const { main } = doc;
    if (main.back && change.kind === 'rename' && !isUntitled(change.to)) void step(doc, () => carry(main, change.to));
    // The file is what the store holds as `disk` again.
    if (change.kind === 'save' || change.kind === 'reload') doc.adrift = false;
    // Nothing unsaved any more, the file under it another, or its name: said at once. A change waits for the pause.
    const atOnce = !snap.dirty || change.kind === 'save' || change.kind === 'reload' || change.kind === 'rename' || change.kind === 'commitSource';
    if (atOnce && !snap.dirty && !holds(doc)) return;
    touch(doc, atOnce);
  }

  /** Its last holder let the store go. */
  function closed(doc: Doc): void {
    const look = lookAt(doc);
    const left = doc.leftUnsaved ?? unsaved(look);
    const wrote = doc.changed;
    clearTimeout(doc.timer);
    docs.delete(doc.store);
    const all = [doc.main, ...doc.apart.values()];
    const last = step(doc, async () => {
      try {
        if (!left || doc.discarded) {
          for (const kept of all) if (doc.discarded || !(await stays(kept))) await empty(doc, kept);
        }
        // Closed with changes nobody was asked about: the draft stays, as whole as it can be.
        else if (wrote && doc.snap.dirty) await settle(doc, look);
      } finally {
        failing.delete(doc);
        for (const kept of [...all, ...doc.apart.values()]) unheld(kept);
      }
    });
    closing.add(last);
    void last.finally(() => closing.delete(last));
  }

  function track(store: DocumentStore): Doc {
    const had = docs.get(store);
    if (had) return had;
    // unfolded: where following starts; what is typed is kept as typed, and folding it in for that would change the page
    const snap = store.snapshot();
    const disk = snap.disk ?? NO_BYTES;
    const doc: Doc = {
      store,
      snap,
      // A store may come here changed already (a replace staged in it before any pane showed it).
      places: snap.dirty ? between(disk, snap.buffer.bytes) : NOTHING,
      main: { slot: null, back: false },
      apart: new Map(),
      changed: false,
      first: 0,
      last: 0,
      rest: 0,
      timer: undefined,
      discarded: false,
      thrown: false,
      full: false,
      saving: null,
      leftUnsaved: null,
      adrift: false,
      adopting: null,
      chain: Promise.resolve(),
      steps: 0,
    };
    docs.set(store, doc);
    placesAt.set(snap.buffer.bytes, { disk, places: doc.places });
    store.subscribe((next, change) => {
      if (!stopped) follow(doc, next, change);
    });
    if (snap.dirty) touch(doc);
    return doc;
  }

  const docOf = (view: KeeperView): Doc | null => {
    const store = view.store();
    return store === null || stopped || isGlanceStore(store) ? null : track(store);
  };

  const followPane = (pane: KeeperPane): (() => void) => {
    const see = (): void => void docOf(pane.view);
    const off = pane.content.onDocumentChange(see);
    see();
    return off;
  };
  const offs: (() => void)[] = [];
  if (panes.panes[0]) offs.push(followPane(panes.panes[0]));
  panes.onSplit(() => {
    const second = panes.panes[1];
    return second && !stopped ? followPane(second) : () => {};
  });

  // Tracked where they are: a replace leaves its changes in stores no pane has shown yet.
  const seeHeld = (): void => {
    if (!stopped) for (const store of deps.held?.stores() ?? []) track(store);
  };
  if (deps.held) offs.push(deps.held.onChange(seeHeld));
  seeHeld();

  /** Everything that waits, written now: the reader is leaving the window, and may not come back to it. */
  const all = (): void => {
    for (const doc of docs.values()) if (doc.changed && !followsSoon(doc)) void now(doc);
  };
  deps.window?.addEventListener('blur', all, { signal: life.signal });
  deps.window?.document.addEventListener('visibilitychange', () => deps.window?.document.hidden && all(), { signal: life.signal });
  // The setting may have been turned off: what is kept of the open documents goes, without waiting for a change to one.
  offs.push(onWritten(() => {
    for (const doc of docs.values()) if (holds(doc) || unsaved(lookAt(doc))) touch(doc, true);
  }));

  /** Resolves with `job`, or after `ms`: a hung folder holds nothing up. */
  const within = async (job: Promise<unknown>, ms: number): Promise<void> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([job, new Promise((resolve) => (timer = setTimeout(resolve, ms)))]);
    clearTimeout(timer);
  };

  /** `text` goes in for `[start, end)` as one step of the store's, and the draft in `slot` is its document's from here on. */
  async function takeIn(doc: Doc, slot: Slot, start: number, end: number, text: Uint8Array): Promise<boolean> {
    const { store } = doc;
    const { path, version } = doc.snap;
    // folded: asked by who calls: no pane holds text the store does not have, or nothing is put back.
    const applied = await storeUnder(store).apply({ range: { file: path, start, end }, replacement: text, label: 'Put back unsaved changes', baseVersion: version });
    if (!applied) return false;
    // Written over by the document's next change, unless keeping is off, and emptied when it is saved.
    const had = doc.main;
    doc.main = { slot, back: true };
    void step(doc, async () => {
      try {
        if (!(await stays(had))) await empty(doc, had);
      } finally {
        unheld(had);
      }
    });
    touch(doc, true);
    return true;
  }

  const clean = (store: DocumentStore): boolean => !store.snapshot().dirty && !viewsOf(store).some((v) => v.sourceHasUnfoldedEdits());

  return {
    shelf,
    run,
    async whyNot(store) {
      if (stopped || isGlanceStore(store)) return null;
      const doc = track(store);
      const look = lookAt(doc);
      if (!unsaved(look)) return null;
      const why = await notKept(look);
      if (why === 'off' && look.main.back) return 'back';
      return why ?? (look.drafts.some(({ places }) => tooLarge(look, places)) ? 'large' : doc.full ? 'full' : null);
    },
    onRoom(cb) {
      roomHeard.add(cb);
      return () => roomHeard.delete(cb);
    },
    onUnheld(cb) {
      unheldHeard.add(cb);
      return () => unheldHeard.delete(cb);
    },
    isOff,
    turnedOff() {
      for (const doc of docs.values()) {
        doc.main.back = false;
        if (holds(doc)) touch(doc, true);
      }
    },
    typed(view) {
      const doc = docOf(view);
      if (!doc) return;
      doc.discarded = doc.thrown = false;
      doc.leftUnsaved = null;
      touch(doc);
    },
    leaving(view) {
      const store = view.store();
      const doc = store === null ? undefined : docs.get(store);
      if (!doc || stopped) return;
      const look = lookAt(doc);
      const typed = view.typed()?.splices.length ?? 0;
      doc.leftUnsaved = unsaved(look);
      if (typed > 0 && doc.leftUnsaved && !doc.discarded) {
        // Text goes with this view that nobody was asked about: its draft stays, and the document's next is another.
        if (!look.drafts.some((d) => d.view === view)) doc.main = { slot: null, back: false };
        void step(doc, async () => {
          await settle(doc, look);
          if (look.main !== doc.main) unheld(look.main);
          unheld(doc.apart.get(view));
          doc.apart.delete(view);
        });
      }
      // When another pane still shows it, what is left is looked at again without this view.
      if (holds(doc)) touch(doc, true);
    },
    adrift(store) {
      const doc = docs.get(store);
      if (!doc || stopped || doc.adrift) return;
      doc.adrift = true;
      if (unsaved(lookAt(doc))) touch(doc, true);
    },
    async beforeSave(bytes) {
      if (stopped || !isReady) return;
      // A document with no file has none a stamp could be compared with.
      const stamps = [...docs.values()]
        .filter((doc) => doc.snap.buffer.bytes === bytes && !isUntitled(doc.snap.path))
        .map((doc) => {
          doc.saving = bytes;
          const look = lookAt(doc);
          const { places } = look.drafts[0]!;
          return step(doc, async () => {
            // Nothing on the shelf: nothing the next start could take for unsaved. What is due stays due, for the save may yet be
            // refused; what is written while it is under way carries the stamp as well, and one that lands leaves nothing to keep.
            // With keeping off, no stamp, for it is written with the text: the worst is a question at the next start that need not be asked.
            if (!doc.thrown && look.main.slot !== null && places.length > 0 && !(await isOff())) await write(doc, look.main, look, places);
          });
        });
      if (stamps.length > 0) await within(Promise.all(stamps), STAMP_MS);
    },
    discarded(stores, windowCloses) {
      for (const store of stores) {
        const doc = docs.get(store);
        if (!doc) continue;
        doc.discarded = true;
        if (!windowCloses) continue;
        doc.thrown = true;
        doc.changed = false;
        clearTimeout(doc.timer);
        doc.timer = undefined;
        void step(doc, () => emptyAll(doc));
      }
    },
    async putBack(store, slot, draft) {
      const doc = track(store);
      if (!clean(store)) return 'changed';
      const { disk } = doc.snap;
      if (disk === null || draft.over === null || !(await isDigestOf(draft.over, disk))) return 'moved';
      if (!clean(store)) return 'changed';
      const whole = wholeOf(draft);
      const places: Patch = whole === null ? draft.places.map(({ from, to, text }) => ({ from, to, text })) : between(disk, whole);
      const one = wholeCharacters(asOne(places, disk) ?? { from: 0, to: 0, text: NO_BYTES }, disk);
      doc.adopting = places;
      try {
        return (await takeIn(doc, slot, one.from, one.to, one.text)) ? 'done' : 'changed';
      } finally {
        doc.adopting = null;
      }
    },
    async adopt(store, slot, text) {
      const doc = track(store);
      return clean(store) && doc.snap.buffer.bytes.length === 0 && takeIn(doc, slot, 0, 0, text);
    },
    async flush() {
      if (stopped || !isReady) return;
      for (const doc of docs.values()) if (doc.changed) void now(doc);
      await Promise.all([...[...docs.values()].map((doc) => doc.chain), ...closing]);
    },
    stop() {
      stopped = true;
      life.abort();
      for (const off of offs.splice(0)) off();
      for (const doc of docs.values()) clearTimeout(doc.timer);
      docs.clear();
    },
  };
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}
