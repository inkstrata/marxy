// The next start: once the first text is on the page, the drafts an earlier start left are read, and each is asked about in
// a notice that waits for its answer. A draft goes back only over the very bytes it was made on; otherwise what was typed
// opens as a page. Nothing here writes to the reader's file, and nothing but "throw away" empties a draft, but for one: a
// draft a save had stamped with exactly what the file now holds is already in the file.
import { plural } from '@marxy/core';
import { dayWords } from '../commands/compare.ts';
import { textOfClosedBytes, type EncodingShell } from '../document/encoding.ts';
import type { DocumentStore } from '../document/store.ts';
import { documentName } from '../document/untitled.ts';
import { ensureNoticesRegion, noticeLine, notify, placeNotice, removeNotice, type NoticeAction } from '../notices/index.ts';
import { plainReason } from '../theme/reader-config.ts';
import { hourMinute } from '../versions/restore.ts';
import type { Keeper } from './keeper.ts';
import { givesDisk } from './patch.ts';
import { decodeDraft, isDigestOf, type Draft, type ReadDraft } from './record.ts';
import type { Slot } from './shelf.ts';
import { typedPage } from './typed-page.ts';

export interface OfferPane {
  /** The pane's `section.marxy-pane`: a question stands in the pane that shows its file. */
  readonly host: HTMLElement;
  readonly content: { store(): DocumentStore | null };
}

export interface OfferDeps {
  readonly keeper: Keeper;
  readonly shell: EncodingShell & {
    peekFile(path: string): Promise<Uint8Array>;
    markOpened?(path: string): Promise<unknown>;
  };
  readonly panes: { readonly panes: readonly OfferPane[]; readonly focused: OfferPane };
  /** The store a view holds for `path`, whatever its spelling; null when none does. */
  storeAt(path: string): DocumentStore | null;
  /** Opens `path` in the pane in front; `landed` runs when it is on screen, which may be after a question of its own, or never. */
  openFile(path: string, landed: () => void): Promise<unknown>;
  /** Opens `text` as a page of its own, beside the document when there is room; false when it was refused. */
  openPage(text: string, label: string): Promise<boolean>;
  /** `cb` when any pane's document opens, changes or closes. */
  onDocument(cb: () => void): () => void;
  readonly ready: Promise<unknown>;
}

/** A draft waiting for its answer. */
interface Waiting {
  slot: Slot;
  readonly read: ReadDraft;
  readonly path: string | null;
  /** The reader asked for it back, and its file is being opened. */
  goingBack: boolean;
  /** Said when it could not go back over the reader's own changes; the next press says it again in its place. */
  refusal?: HTMLElement;
}

/** How a draft's file is now: as the draft was made on it, or why it cannot go back; `saved`: it holds the draft's changes. */
type FileNow = 'same' | 'saved' | 'changed' | 'gone' | 'unread';

/** Why the changes cannot go back, for a question and for the page. */
const WHY: Readonly<Record<'changed' | 'gone' | 'unread', (name: string) => string>> = {
  changed: (name) => `${name} changed after that`,
  gone: (name) => `${name} is no longer where it was`,
  unread: (name) => `${name} could not be read`,
};

export const typedWhen = (time: string, now: number = Date.now()): string => {
  const t = Date.parse(time);
  return Number.isNaN(t) ? 'at a time that was not kept' : `${dayWords(t, now)}, ${hourMinute(t)}`;
};

/** The question about a draft of `name`, whose file is `now`. */
export function question(draft: Draft, name: string, now: Exclude<FileNow, 'saved'>): string {
  const facts = `${plural(draft.places.length, 'place')}, last typed ${typedWhen(draft.time)}`;
  if (now === 'same') return `Marxy closed before your changes to ${name} were saved · ${facts}`;
  if (now === 'changed') return `${name} changed after Marxy closed, so your unsaved changes cannot go back into it · ${facts}`;
  return `${WHY[now](name)}, and Marxy closed before your changes to it were saved · ${facts}`;
}

/** Reads what waits on the shelf and asks about it. Returns what stops it. */
export function offerDrafts(deps: OfferDeps): () => void {
  const { keeper, panes, shell } = deps;
  /** Newest first. One that was answered, or dismissed until the next start, is not in it. */
  const waiting: Waiting[] = [];
  /** The question that stands in each pane. */
  const standing = new Map<HTMLElement, { readonly about: Waiting; readonly line: HTMLElement; readonly elsewhere: boolean }>();
  let stopped = false;
  let looking: Promise<void> | null = null;
  let again = false;

  const paneShowing = (store: DocumentStore | null): OfferPane | undefined => (store === null ? undefined : panes.panes.find((p) => p.content.store() === store));
  /** The pane that shows the file of `w`, with its store. */
  const shownIn = (w: Waiting): { readonly pane: OfferPane; readonly store: DocumentStore } | null => {
    const store = w.path === null ? null : deps.storeAt(w.path);
    const pane = paneShowing(store);
    return store && pane ? { pane, store } : null;
  };
  const drop = (w: Waiting): void => {
    const at = waiting.indexOf(w);
    if (at >= 0) waiting.splice(at, 1);
  };

  async function fileNow(draft: Draft, store: DocumentStore | null): Promise<FileNow> {
    let bytes = store?.snapshot().disk ?? null;
    if (bytes === null) {
      try {
        // The reader had it open when they typed in it, as the files of the saved layout were.
        await shell.markOpened?.(draft.path).catch(() => undefined);
        bytes = await textOfClosedBytes(shell, draft.path, await shell.peekFile(draft.path));
      } catch (e) {
        return (e as { code?: unknown } | null)?.code === 'not-found' ? 'gone' : 'unread';
      }
    }
    if (await isDigestOf(draft.over, bytes)) return givesDisk(draft.places, bytes) ? 'saved' : 'same';
    return draft.saving !== null && (await isDigestOf(draft.saving, bytes)) ? 'saved' : 'changed';
  }

  // ---- the answers --------------------------------------------------------------------------------------------------

  async function throwAway(w: Waiting, pane: HTMLElement): Promise<void> {
    const done = await keeper.shelf.empty(w.slot);
    if (done.result === 'failed') return void notify({ kind: 'error', text: `Not thrown away · ${plainReason(done.error, '')}` }, { pane });
    drop(w);
    const line = noticeLine({
      kind: 'done',
      text: 'Thrown away',
      actions: [
        {
          label: 'Undo',
          onClick: () => {
            removeNotice(line);
            void keeper.shelf.put(null, w.slot.bytes).then((put) => {
              if (put.result !== 'kept') return void notify({ kind: 'error', text: `It could not be kept again${put.result === 'failed' ? ` · ${plainReason(put.error, '')}` : ' · there is no room'}` }, { pane });
              waiting.push({ ...w, slot: put.slot, goingBack: false });
              soon();
            });
          },
        },
      ],
    });
    placeNotice(ensureNoticesRegion(pane), line);
    soon();
  }

  async function openTyped(w: Waiting, draft: Draft, name: string, why: string): Promise<void> {
    // Answered for this start, and still on the shelf.
    drop(w);
    if (await deps.openPage(typedPage(draft, name, why, typedWhen(draft.time)), `What you typed in ${name}`)) return;
    waiting.push(w);
    soon();
  }

  /** The changes go back into the file's store, now that a pane shows it. */
  async function goBack(w: Waiting, draft: Draft, name: string): Promise<void> {
    const shown = shownIn(w);
    if (!shown) {
      w.goingBack = false;
      return soon();
    }
    const done = await keeper.putBack(shown.store, w.slot, draft).finally(() => (w.goingBack = false));
    const pane = shown.pane.host;
    if (w.refusal) removeNotice(w.refusal);
    if (done === 'done') {
      drop(w);
      takeDown(w);
      notify({ kind: 'done', text: `Your changes are back in ${name} · they are not saved yet` }, { pane });
    } else if (done === 'changed') {
      const why = `you had changed ${name} since`;
      const line = noticeLine({
        kind: 'refused',
        text: `You have changed ${name} since · undo that first, or open what you typed`,
        actions: [
          {
            label: 'Open what you typed',
            onClick: () => {
              removeNotice(line);
              takeDown(w);
              void openTyped(w, draft, name, why);
            },
          },
        ],
      });
      w.refusal = line;
      placeNotice(ensureNoticesRegion(pane), line);
    } else takeDown(w);
    soon();
  }

  function takeDown(w: Waiting): void {
    for (const [host, up] of [...standing]) {
      if (up.about !== w) continue;
      standing.delete(host);
      removeNotice(up.line);
    }
  }

  // ---- the questions ------------------------------------------------------------------------------------------------

  function ask(w: Waiting, pane: OfferPane, now: Exclude<FileNow, 'saved'>, elsewhere: boolean): void {
    const { host } = pane;
    const name = w.path === null ? null : documentName(w.path);
    /** The question goes, then its answer runs. */
    const answer = (label: string, run: () => unknown): NoticeAction => ({
      label,
      onClick: () => {
        takeDown(w);
        void run();
      },
    });
    const throwIt = (label: string): NoticeAction => answer(label, () => throwAway(w, host));
    let text: string;
    let actions: NoticeAction[];
    if (w.read.result === 'newer') {
      // Said and left alone: the Marxy that wrote it can still put it back.
      text = `A newer Marxy kept unsaved changes${name === null ? '' : ` to ${name}`} that this one cannot read · they are left as they are`;
      actions = [];
    } else if (w.read.result === 'damaged') {
      text = `Unsaved changes Marxy kept${name === null ? '' : ` to ${name}`} are damaged and could not be read · ${name === null ? 'your files are as they were' : 'the file is as it was'}`;
      actions = [throwIt('Throw it away')];
    } else {
      const { draft } = w.read;
      text = question(draft, name!, now);
      actions =
        now === 'same'
          ? [
              {
                label: 'Put them back',
                onClick: () => {
                  // A second press, or a key held down, while the first is at work.
                  if (w.goingBack) return;
                  w.goingBack = true;
                  // Stays up until they are back: a document changed meanwhile is undone first, and this is pressed again.
                  if (shownIn(w)) return void goBack(w, draft, name!);
                  takeDown(w);
                  let landed = false;
                  const land = (): void => {
                    landed = true;
                    w.goingBack = true;
                    void goBack(w, draft, name!);
                  };
                  // Not on screen yet: refused, or waiting for an answer about what is open there. The question stands again.
                  void deps.openFile(draft.path, land).finally(() => {
                    if (!landed) w.goingBack = false;
                    soon();
                  });
                },
              },
              throwIt('Throw them away'),
            ]
          : [answer('Open what you typed', () => openTyped(w, draft, name!, WHY[now](name!))), throwIt('Throw it away')];
    }
    const line = noticeLine({
      kind: actions.length === 0 ? 'info' : 'decision',
      text,
      actions,
      // Not now: it stays on the shelf, and is asked about at the next start.
      onDismiss: () => {
        standing.delete(host);
        drop(w);
        soon();
      },
    });
    standing.set(host, { about: w, line, elsewhere });
    // A question takes the focus, but nobody pressed anything to get this one: a reader who is already typing keeps it.
    const at = document.activeElement;
    placeNotice(ensureNoticesRegion(host), line);
    if (at instanceof HTMLElement && (at.isContentEditable || at.matches('input, textarea'))) at.focus({ preventScroll: true });
  }

  /** One question in each pane that has one to ask: about its own file, or, in the pane in front, about one no pane shows. */
  async function look(): Promise<void> {
    // An open clears a pane's notices: a question that went so is asked again, where its file is now.
    for (const [host, up] of [...standing]) if (!up.line.isConnected) standing.delete(host);
    for (const pane of [...panes.panes]) {
      while (!stopped && !standing.has(pane.host)) {
        const asked = new Set([...standing.values()].map((up) => up.about));
        const free = waiting.filter((w) => !asked.has(w));
        const front = pane === panes.focused && ![...standing.values()].some((up) => up.elsewhere);
        const w = free.find((c) => !c.goingBack && shownIn(c)?.pane === pane) ?? (front ? free.find((c) => !c.goingBack && shownIn(c) === null) : undefined);
        if (!w) break;
        const shown = shownIn(w);
        const now = w.read.result === 'ok' ? await fileNow(w.read.draft, shown?.store ?? null) : 'same';
        if (now === 'saved') {
          // Marxy closed between writing the file and emptying the draft.
          drop(w);
          await keeper.shelf.empty(w.slot);
          continue;
        }
        // Another document may have opened while the file was read: looked at again from the start.
        if (stopped || !waiting.includes(w) || !pane.host.isConnected || shownIn(w)?.store !== shown?.store) {
          again = true;
          break;
        }
        ask(w, pane, now, shown === null);
      }
    }
  }

  function soon(): void {
    if (stopped) return;
    if (looking !== null) {
      again = true;
      return;
    }
    if (waiting.length === 0) return;
    looking = new Promise<void>((resolve) => setTimeout(resolve, 0))
      .then(look)
      .catch((e: unknown) => console.warn(`marxy: unsaved changes: ${String(e)}`))
      .finally(() => {
        looking = null;
        if (!again) return;
        again = false;
        soon();
      });
  }

  async function start(): Promise<void> {
    await deps.ready;
    const { drafts, errors } = await keeper.shelf.read();
    for (const e of errors) console.warn(`marxy: unsaved changes that could not be read: ${String(e)}`);
    for (const slot of drafts) {
      const read = await decodeDraft(slot.bytes);
      if (stopped) return;
      // Written since this start began.
      if (read.result === 'ok' && read.draft.run === keeper.run) continue;
      waiting.push({ slot, read, path: read.result === 'ok' ? read.draft.path : read.path, goingBack: false });
    }
    // Those with something to answer first; what is only said comes last.
    const time = (w: Waiting): string => (w.read.result === 'ok' ? w.read.draft.time : w.read.result === 'damaged' ? '1' : '');
    waiting.sort((a, b) => time(b).localeCompare(time(a)));
    soon();
  }

  const off = deps.onDocument(soon);
  void start().catch((e: unknown) => console.warn(`marxy: unsaved changes could not be looked for: ${String(e)}`));
  return () => {
    stopped = true;
    off();
    for (const up of standing.values()) removeNotice(up.line);
    standing.clear();
  };
}
