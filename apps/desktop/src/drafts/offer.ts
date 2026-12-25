// The next start: once the first text is on the page, the drafts an earlier start left are read, and each is asked about in
// a notice that waits for its answer. A draft goes back only over the very bytes it was made on; otherwise what was typed
// opens as a page. A draft whose document closed and left it on the shelf comes here too (`Keeper.onUnheld`), to be listed and
// thrown away like the others, and is asked about at the next start. Nothing here writes to the reader's file, and nothing empties a draft but "throw away", turning keeping off
// (said, with an Undo), and one more: a draft a save had stamped with exactly what the file now holds is already in the file.
//
// A draft that holds a whole text (a document with no file, or a file that changed under the reader) opens as a new document
// and is that document's from then on.
import { countWords, dirname, plural, sizeWords } from '@marxy/core';
import { parseConfig } from '@marxy/theme/src/config.ts';
import { dayWords } from '../commands/compare.ts';
import { pageText, textOfClosedBytes, type EncodingShell } from '../document/encoding.ts';
import type { DocumentStore } from '../document/store.ts';
import { documentName, versionLabel, versionOf } from '../document/untitled.ts';
import { remap, type PathMove } from '../files/moved.ts';
import { ensureNoticesRegion, noticeLine, notify, placeNotice, removeNotice, type NoticeAction } from '../notices/index.ts';
import { plainReason } from '../theme/reader-config.ts';
import { onWritten, type Write } from '../theme/written.ts';
import { hourMinute } from '../versions/restore.ts';
import type { Keeper, ScratchNames } from './keeper.ts';
import { givesDisk } from './patch.ts';
import { decodeDraft, encodeDraft, isDigestOf, wholeOf, type Draft, type ReadDraft } from './record.ts';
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
    markOpened(path: string): Promise<unknown>;
    configPaths(): Promise<{ readonly config: string }>;
  };
  readonly panes: { readonly panes: readonly OfferPane[]; readonly focused: OfferPane };
  /** The store a view holds for `path`, whatever its spelling; null when none does. */
  storeAt(path: string): DocumentStore | null;
  /** Opens `path` in the pane in front; `landed` runs when it is on screen, which may be after a question of its own, or never. */
  openFile(path: string, landed: () => void): Promise<unknown>;
  /**
   * The store of `path`, held with no pane as a replace holds one, when opening it would ask about unsaved changes in the
   * pane in front; null when it can be opened, or cannot be held. `settle` lets it go if nothing went into it.
   */
  stage(path: string): Promise<{ readonly store: DocumentStore; settle(): void } | null>;
  /** Opens `text` as a page of its own, beside the document when there is room; false when it was refused. */
  openPage(text: string, label: string): Promise<boolean>;
  /** Opens a new, empty document beside the one in front when there is room; `landed` gets its store when it is on screen, or never. */
  openNew(names: ScratchNames, landed: (store: DocumentStore) => void): Promise<unknown>;
  /** `cb` when any pane's document opens, changes or closes. */
  onDocument(cb: () => void): () => void;
  readonly ready: Promise<unknown>;
}

/** A draft an earlier start left, or a document that is closed now. */
interface Waiting {
  slot: Slot;
  read: ReadDraft;
  /** Its file, as it is called now; null for a document with no file, and where the draft does not say. */
  path: string | null;
  /** The reader asked for it back, and its file is being opened. */
  goingBack: boolean;
  /** One of several the reader asked to be shown, one at a time. */
  shown: boolean;
  /** Off the shelf, with `slot.bytes` for the Undo beside "Thrown away". */
  thrown: boolean;
  /** Let go of by a document of this start, and so listed and never asked about unasked: Marxy did not close before it was saved. */
  readonly closedHere: boolean;
  readonly key: string;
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

/** Past this a text's words are not counted for a question: its size is said. */
const COUNT_BYTES = 256 * 1024;

/** What a draft is called: its file's name, the name its document had, or that it was a new one. */
export const nameOf = (draft: Pick<Draft, 'over' | 'path' | 'label'>): string => (draft.over === null ? (draft.label === undefined ? 'a new document' : `“${draft.label}”`) : documentName(draft.path));

/** A whole text in a few words: how it begins, and how long it is. */
function lengthOf(text: Uint8Array): string {
  return text.length > COUNT_BYTES ? sizeWords(text.length) : plural(countWords(pageText(text), { markdown: true }), 'word');
}
function beginning(text: Uint8Array): string {
  const line = pageText(text.subarray(0, 512)).split(/[\r\n]+/).map((l) => l.replace(/^[\s#>*+-]+/, '').trim()).find((l) => l !== ''); // scale: 512 bytes
  if (line === undefined) return '';
  const chars = [...line];
  return chars.length <= 24 ? `“${line}”, ` : `“${chars.slice(0, 24).join('').replace(/\s+\S*$/, '')}…”, `;
}

/** The question about a draft of `name`, whose file is `now`; `closedHere`: of a document the reader closed in this start. */
export function question(draft: Draft, name: string, now: Exclude<FileNow, 'saved'>, closedHere = false): string {
  const last = `last typed ${typedWhen(draft.time)}`;
  const whole = wholeOf(draft);
  if (draft.over === null) return `Marxy closed before ${name} was saved · ${beginning(whole!)}${lengthOf(whole!)}, ${last}`;
  const facts = `${plural(draft.places.length, 'place')}, ${last}`;
  if (now === 'same') return `${closedHere ? `Your changes to ${name} were not saved` : `Marxy closed before your changes to ${name} were saved`} · ${facts}`;
  const text = whole === null ? facts : `the whole text as you had it is kept, ${lengthOf(whole)}, ${last}`;
  if (now === 'changed') return `${name} has changed on disk, so your unsaved changes cannot go back into it · ${text}`;
  return `${WHY[now](name)}, and ${closedHere ? 'your changes to it were not saved' : 'Marxy closed before your changes to it were saved'} · ${text}`;
}

/** The documents `drafts` are of, by name, each once: files, then new documents. */
export function namesOf(drafts: readonly Draft[]): readonly string[] {
  const unnamed = (d: Draft): boolean => d.over === null && d.label === undefined;
  const files = new Map(drafts.filter((d) => !unnamed(d)).map((d) => [d.over === null ? `${d.path} ${d.time}` : d.path, nameOf(d)]));
  return [...files.values(), ...drafts.filter(unnamed).map(nameOf)];
}

/** One question for several documents that are not on screen. */
export function questionOfSeveral(names: readonly string[]): string {
  return `Marxy closed before ${plural(names.length, 'document')} were saved: ${listed(names)}`;
}

const listed = (names: readonly string[]): string =>
  names.length === 1 ? names[0]! : names.length <= 3 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}` : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;

/** A draft of an earlier start in a list: whose it is, how much, when, and what can be done with it. */
export interface Left {
  /** The same for as long as the draft waits, whatever is done to the others. */
  readonly key: string;
  readonly name: string;
  readonly path: string | null;
  /** "3 places", "340 words", and why it cannot go back where it cannot. */
  readonly facts: string;
  readonly when: string;
  /** What gives the text back; null for one that cannot be read. */
  readonly answer: { readonly label: string; run(): void } | null;
  /** Null for one a newer Marxy wrote, which is left as it is. */
  readonly throwAway: (() => void) | null;
}

/** What a list says of `draft` beside its name. */
export function factsOf(draft: Draft, now: Exclude<FileNow, 'saved'>): string {
  const whole = wholeOf(draft);
  const much = whole === null ? plural(draft.places.length, 'place') : lengthOf(whole);
  return draft.over === null || now === 'same' ? much : `${much} · ${{ changed: 'the file has changed', gone: 'the file is not there', unread: 'the file cannot be read' }[now]}`;
}

/** Whether a write of the settings turned keeping off: on before it, off after it. Off already, by hand or not, is not a turning off, nor is an Undo. */
export function turnedOff({ before, after, undone }: Pick<Write, 'before' | 'after' | 'undone'>): boolean {
  if (undone) return false;
  if (parseConfig(after).config.keepUnsaved) return false;
  const was = parseConfig(before);
  // What could not be read may have said it was off.
  return was.parseError === undefined && was.config.keepUnsaved;
}

export interface Offer {
  /** A file or folder has another name: the drafts that wait for an answer go with it. */
  moved(move: PathMove): Promise<void>;
  /** What earlier starts and documents closed since left, and nobody has answered, newest first, with each file looked at now. */
  left(): Promise<readonly Left[]>;
  /** How many of them there are; how many of those can be thrown away, and their size. */
  waits(): { readonly listed: number; readonly drafts: number; readonly bytes: number };
  /** Throws those away for good: whoever calls has asked. */
  throwAll(): Promise<{ readonly thrown: number; readonly errors: readonly unknown[] }>;
  /** `cb` when any of this may be different. */
  onLeft(cb: () => void): () => void;
  stop(): void;
}

/** Reads what waits on the shelf and asks about it. Returns what stops it. */
export function offerDrafts(deps: OfferDeps): Offer {
  const { keeper, panes, shell } = deps;
  /** Newest first. One that was answered, or dismissed until the next start, is not in it. */
  const waiting: Waiting[] = [];
  /** Every draft on the shelf that no open document holds, or can be put there again by an Undo: those dismissed or only looked at too. */
  const shelved = new Set<Waiting>();
  /** The question that stands in each pane; `elsewhere`: about files no pane shows. */
  const standing = new Map<HTMLElement, { readonly about: readonly Waiting[]; readonly line: HTMLElement; readonly elsewhere: boolean }>();
  let stopped = false;
  let looking: Promise<void> | null = null;
  let again = false;
  /** What changes a draft's place on the shelf, one at a time: a rename may come while an answer is at work. */
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
    const run = turn.then(job);
    turn = run.catch(() => undefined);
    return run;
  };
  let started = false;
  /** The notice that keeping was turned off, with the only way back to what went (`gone`): it stands until it is answered. */
  let wayBack: { readonly line: HTMLElement; readonly gone: readonly Waiting[] } | null = null;
  const watching = new Set<() => void>();
  const tell = (): void => {
    for (const cb of [...watching]) cb();
  };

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
        await shell.markOpened(draft.path).catch(() => undefined);
        bytes = await textOfClosedBytes(shell, draft.path, await shell.peekFile(draft.path));
      } catch (e) {
        return (e as { code?: unknown } | null)?.code === 'not-found' ? 'gone' : 'unread';
      }
    }
    if (draft.over !== null && (await isDigestOf(draft.over, bytes))) return givesDisk(draft.places, bytes) ? 'saved' : 'same';
    return draft.saving !== null && (await isDigestOf(draft.saving, bytes)) ? 'saved' : 'changed';
  }

  // ---- the answers --------------------------------------------------------------------------------------------------

  /**
   * The keeper's from here on, or gone. Or another running copy's: the shelf said `changed`, so that one wrote it again or
   * answered it. What is there now is not what was asked about here, was not thrown away, and an Undo brings nothing of it back.
   */
  const forget = (w: Waiting): void => {
    drop(w);
    shelved.delete(w);
    tell();
  };

  async function throwAway(w: Waiting, pane: HTMLElement): Promise<void> {
    const done = await keeper.shelf.empty(w.slot);
    if (done.result === 'failed') {
      soon();
      return void notify({ kind: 'error', text: `Not thrown away · ${plainReason(done.error, '')}` }, { pane });
    }
    if (done.result === 'changed') {
      forget(w);
      soon();
      return void notify({ kind: 'refused', text: 'Left as it is · another copy of Marxy has changed it since' }, { pane });
    }
    sayThrown([w], () => 'Thrown away', pane);
  }

  /** `went` are off the shelf: said, with the way back while the notice stands; `stays`: until it is answered, not for a moment. */
  function sayThrown(went: readonly Waiting[], says: (gone: readonly Waiting[]) => string, pane: HTMLElement, stays = false): void {
    // One such notice stands at a time, so it takes over the way back of the one before it.
    const gone = stays && wayBack !== null ? [...wayBack.gone, ...went] : went;
    for (const w of gone) {
      drop(w);
      w.thrown = true;
    }
    const answered = (): void => {
      if (wayBack?.line === line) wayBack = null;
    };
    const line = noticeLine({
      kind: stays ? 'info' : 'done',
      text: says(gone),
      onDismiss: answered,
      actions: [
        {
          label: 'Undo',
          onClick: () => {
            answered();
            removeNotice(line);
            void inTurn(async () => {
              // One that went back into its document while it was being thrown away is that document's.
              const back = gone.filter((w) => shelved.has(w));
              for (const [i, w] of back.entries()) {
                const put = await keeper.shelf.put(null, w.slot.bytes);
                if (put.result !== 'kept') {
                  notify({ kind: 'error', text: `${back.length === 1 ? 'It' : 'Not all of it'} could${back.length === 1 ? ' not' : ''} be kept again${put.result === 'failed' ? ` · ${plainReason(put.error, '')}` : ' · there is no room'}` }, { pane });
                  // Those not brought back keep their way back, and only they are named.
                  sayThrown(back.slice(i), says, pane, stays);
                  break;
                }
                Object.assign(w, { slot: put.slot, thrown: false });
                if (!w.closedHere) waiting.push(w);
              }
              tell();
              soon();
            });
          },
        },
      ],
    });
    if (stays) {
      if (wayBack !== null) removeNotice(wayBack.line);
      wayBack = { line, gone };
    }
    placeNotice(ensureNoticesRegion(pane), line);
    tell();
    soon();
  }

  /** An open clears a pane's notices: the way back is put up again. */
  const keepWayBack = (): void =>
    void setTimeout(() => {
      if (!stopped && wayBack !== null && !wayBack.line.isConnected) placeNotice(ensureNoticesRegion(panes.focused.host), wayBack.line);
    }, 0);

  /** Those that can be thrown away. One a newer Marxy wrote is left to it, and one that is going back is its document's. */
  const throwable = (): Waiting[] => [...shelved].filter((w) => !w.thrown && !w.goingBack && w.read.result !== 'newer');

  async function emptied(about: readonly Waiting[]): Promise<{ readonly gone: Waiting[]; readonly errors: unknown[] }> {
    const gone: Waiting[] = [];
    const errors: unknown[] = [];
    for (const w of about) {
      // Asked back while the ones before it went: it is its document's.
      if (stopped || w.goingBack) continue;
      const done = await keeper.shelf.empty(w.slot);
      if (done.result === 'failed') {
        errors.push(done.error);
        continue;
      }
      if (done.result === 'changed') forget(w);
      else gone.push(w);
      takeDown(w);
    }
    return { gone, errors };
  }

  /** Said of what happened and not of how the setting is, which may be on again, by hand too, while this stands. */
  const saysOff = (gone: readonly Waiting[]): string => {
    const names = namesOf(gone.flatMap((w) => (w.read.result === 'ok' ? [w.read.draft] : [])));
    return `Keeping unsaved changes was turned off · what was kept${names.length === 0 ? '' : ` of ${listed(names)}`} is thrown away`;
  };

  /** Off means off: when a write of the settings turned it off, what earlier starts kept goes too, and is said to have gone. */
  async function goWhenOff(write: Write): Promise<void> {
    if (!turnedOff(write) || write.path !== (await shell.configPaths()).config) return;
    // On again by now: nothing goes.
    if (!(await keeper.isOff()) || stopped) return;
    keeper.turnedOff();
    const { gone, errors } = await emptied(throwable());
    const { host } = panes.focused;
    if (errors.length > 0) notify({ kind: 'error', text: `Unsaved changes kept from before could not all be thrown away · ${plainReason(errors[0], '')}` }, { pane: host });
    if (gone.length > 0) sayThrown(gone, saysOff, host, true);
    soon();
  }

  /** The whole text as a new document, unsaved from its first moment; the draft is its own from then on. */
  async function openWhole(w: Waiting, draft: Draft, text: Uint8Array): Promise<void> {
    if (w.goingBack) return;
    w.goingBack = true;
    const version = versionOf(draft.path);
    const names: ScratchNames = draft.over === null ? { label: draft.label, saveIn: draft.saveIn, ...(version === null ? {} : { file: version }) } : { label: versionLabel(nameOf(draft)), saveIn: dirname(draft.path) };
    let landed = false;
    const land = (store: DocumentStore): void => {
      landed = true;
      w.goingBack = true;
      void inTurn(async () => {
        if (!(await keeper.adopt(store, w.slot, text))) return;
        forget(w);
        notify({ kind: 'done', text: `${draft.over === null ? 'It is back' : 'Your version is open'} as a new document · it is not saved yet` }, { pane: paneShowing(store)?.host });
      }).finally(() => {
        w.goingBack = false;
        soon();
      });
    };
    // Not on screen yet: refused, or waiting for an answer about what is open there. The question stands again.
    await deps.openNew(names, land).finally(() => {
      if (!landed) w.goingBack = false;
      soon();
    });
  }

  async function openTyped(w: Waiting, draft: Draft, name: string, why: string): Promise<void> {
    const whole = wholeOf(draft);
    if (whole !== null) return openWhole(w, draft, whole);
    // Answered for this start, and still on the shelf.
    drop(w);
    if (await deps.openPage(typedPage(draft, name, why, typedWhen(draft.time)), `What you typed in ${name}`)) return;
    // Asked for twice while the page was refused, it is asked about once.
    if (!waiting.includes(w)) waiting.push(w);
    soon();
  }

  /**
   * The changes go back without opening the file, when the pane in front has unsaved changes of its own: opening it there would
   * ask the reader to save or drop those, which may be the ones just put back. False when the file is to be opened after all.
   */
  async function goBackUnseen(w: Waiting): Promise<boolean> {
    if (w.read.result !== 'ok' || w.path === null) return false;
    const { draft } = w.read;
    const staged = await deps.stage(w.path);
    if (!staged) return false;
    const done = await keeper.putBack(staged.store, w.slot, draft);
    if (done !== 'done') {
      staged.settle();
      return false;
    }
    forget(w);
    takeDown(w);
    notify({ kind: 'done', text: `Your changes are back in ${nameOf(draft)} · it has a tab, and they are not saved yet` }, { pane: panes.focused.host });
    return true;
  }

  /** The changes go back into the file's store, now that a pane shows it. */
  async function goBack(w: Waiting): Promise<void> {
    if (w.read.result !== 'ok') return;
    const { draft } = w.read;
    const name = nameOf(draft);
    const shown = shownIn(w);
    if (!shown) {
      w.goingBack = false;
      return soon();
    }
    const done = await keeper.putBack(shown.store, w.slot, draft).finally(() => (w.goingBack = false));
    const pane = shown.pane.host;
    if (w.refusal) removeNotice(w.refusal);
    if (done === 'done') {
      forget(w);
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
              void openTyped(w, draftNow(w, draft), name, why);
            },
          },
        ],
      });
      w.refusal = line;
      placeNotice(ensureNoticesRegion(pane), line);
    } else takeDown(w);
    soon();
  }

  function putThemBack(w: Waiting): void {
    // A second press, or a key held down, while the first is at work.
    if (w.goingBack) return;
    w.goingBack = true;
    // Stays up until they are back: a document changed meanwhile is undone first, and this is pressed again.
    if (shownIn(w)) return void inTurn(() => goBack(w));
    takeDown(w);
    let landed = false;
    const land = (): void => {
      landed = true;
      w.goingBack = true;
      void inTurn(() => goBack(w));
    };
    // Not on screen yet: refused, or waiting for an answer about what is open there. The question stands again.
    void inTurn(() => goBackUnseen(w))
      .then((back) => (back ? undefined : deps.openFile(w.path!, land)))
      .finally(() => {
        if (!landed) w.goingBack = false;
        soon();
      });
  }

  function takeDown(w: Waiting): void {
    for (const [host, up] of [...standing]) {
      if (!up.about.includes(w)) continue;
      standing.delete(host);
      removeNotice(up.line);
    }
  }

  // ---- the questions ------------------------------------------------------------------------------------------------

  /** The draft as it is on the shelf now: a rename may have written it again since the question was put. */
  const draftNow = (w: Waiting, then: Draft): Draft => (w.read.result === 'ok' ? w.read.draft : then);

  function ask(w: Waiting, pane: OfferPane, now: Exclude<FileNow, 'saved'>, elsewhere: boolean): void {
    const { host } = pane;
    const name = w.read.result === 'ok' ? nameOf(w.read.draft) : w.path === null ? null : documentName(w.path);
    /** The question goes, then its answer runs. */
    const answer = (label: string, run: () => unknown): NoticeAction => ({
      label,
      onClick: () => {
        takeDown(w);
        void run();
      },
    });
    const throwIt = (label: string): NoticeAction => answer(label, () => inTurn(() => throwAway(w, host)));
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
      text = question(draft, name!, now, w.closedHere);
      const whole = wholeOf(draft);
      const goes = draft.over !== null && now === 'same';
      actions =
        whole !== null && !goes
          ? [answer('Open it', () => openWhole(w, draftNow(w, draft), whole)), throwIt('Throw it away')]
          : now === 'same'
          ? [
              { label: 'Put them back', onClick: () => putThemBack(w) },
              throwIt('Throw them away'),
            ]
          : [answer('Open what you typed', () => openTyped(w, draftNow(w, draft), name!, WHY[now as keyof typeof WHY](name!))), throwIt('Throw it away')];
    }
    stand(host, [w], elsewhere, text, actions);
  }

  /** Several that no pane shows are said at once, and asked about one after another when the reader wants to see them. */
  function askOfSeveral(about: readonly Waiting[], names: readonly string[], { host }: OfferPane): void {
    const show = (): void => {
      for (const w of about) w.shown = true;
      takeDown(about[0]!);
      soon();
    };
    stand(host, about, true, questionOfSeveral(names), [{ label: 'Show them', onClick: show }]);
  }

  function stand(host: HTMLElement, about: readonly Waiting[], elsewhere: boolean, text: string, actions: readonly NoticeAction[]): void {
    const line = noticeLine({
      kind: actions.length === 0 ? 'info' : 'decision',
      text,
      actions,
      // Not now: it stays on the shelf, and is asked about at the next start.
      onDismiss: () => {
        standing.delete(host);
        for (const w of about) drop(w);
        soon();
      },
    });
    standing.set(host, { about, line, elsewhere });
    // A question takes the focus, but nobody pressed anything to get this one: a reader who is already typing keeps it.
    const at = document.activeElement;
    placeNotice(ensureNoticesRegion(host), line);
    if (at instanceof HTMLElement && (at.isContentEditable || at.matches('input, textarea'))) at.focus({ preventScroll: true });
  }

  /** One question in each pane that has one to ask: about its own file, or, in the pane in front, about one no pane shows. */
  async function look(): Promise<void> {
    // An open clears a pane's notices: a question that went so is asked again, where its file is now; and so is one about a file
    // that was on no screen and has come to one.
    for (const [host, up] of [...standing]) {
      if (up.line.isConnected && !(up.elsewhere && up.about.some((w) => shownIn(w) !== null))) continue;
      standing.delete(host);
      removeNotice(up.line);
    }
    for (const pane of [...panes.panes]) {
      while (!stopped && !standing.has(pane.host)) {
        const asked = new Set([...standing.values()].flatMap((up) => up.about));
        const free = waiting.filter((w) => !asked.has(w) && !w.goingBack);
        const front = pane === panes.focused && ![...standing.values()].some((up) => up.elsewhere);
        const far = front ? free.filter((w) => shownIn(w) === null) : [];
        const own = free.find((w) => shownIn(w)?.pane === pane);
        if (!own && (await askedOfSeveral(far, pane))) break;
        const w = own ?? far[0];
        if (!w) break;
        const shown = shownIn(w);
        const now = w.read.result === 'ok' && w.path !== null ? await fileNow(w.read.draft, shown?.store ?? null) : 'same';
        if (now === 'saved') {
          await letGo(w);
          continue;
        }
        // Another document may have opened while the file was read: looked at again from the start.
        if (stopped || !waiting.includes(w) || w.goingBack || !pane.host.isConnected || shownIn(w)?.store !== shown?.store) {
          again = true;
          break;
        }
        ask(w, pane, now, shown === null);
      }
    }
  }

  /** Marxy closed between writing the file and emptying the draft: there is nothing to ask. */
  const letGo = (w: Waiting): Promise<void> => {
    forget(w);
    return inTurn(async () => void (await keeper.shelf.empty(w.slot)));
  };

  /** Asks about those of `far` not yet shown one by one, when they are of more than one document that Marxy closed on. True when the pane is done with. */
  async function askedOfSeveral(far: readonly Waiting[], pane: OfferPane): Promise<boolean> {
    const few = (): { readonly about: Waiting[]; readonly names: readonly string[] } => {
      const about = far.filter((w) => !w.shown && !w.closedHere && w.read.result === 'ok' && waiting.includes(w));
      return { about, names: namesOf(about.map((w) => (w.read as { draft: Draft }).draft)) };
    };
    if (few().names.length < 2) return false;
    // Only a stamped draft can be in its file already, and seldom one is.
    for (const w of few().about) {
      if (w.read.result === 'ok' && w.read.draft.saving !== null && (await fileNow(w.read.draft, null)) === 'saved') await letGo(w);
    }
    const { about, names } = few();
    if (names.length < 2) return false;
    if (stopped || !pane.host.isConnected || about.some((w) => w.goingBack || shownIn(w) !== null)) again = true;
    else askOfSeveral(about, names, pane);
    return true;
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

  const pathIn = (read: ReadDraft): string | null => (read.result !== 'ok' ? read.path : read.draft.over === null ? null : read.draft.path);

  /** Not asked about now, for the reader has just closed its document. */
  let unheld = 0;
  const offUnheld = keeper.onUnheld((slot) => void inTurn(async () => {
    const read = await decodeDraft(slot.bytes);
    if (stopped) return;
    shelved.add({ slot, read, path: pathIn(read), goingBack: false, shown: false, thrown: false, closedHere: true, key: `closed-${++unheld}` });
    tell();
  }));

  async function start(): Promise<void> {
    await deps.ready;
    const { drafts, errors } = await keeper.shelf.read();
    for (const e of errors) console.warn(`marxy: unsaved changes that could not be read: ${String(e)}`);
    for (const slot of drafts) {
      const read = await decodeDraft(slot.bytes);
      if (stopped) return;
      // Written since this start began.
      if (read.result === 'ok' && read.draft.run === keeper.run) continue;
      const w: Waiting = { slot, read, path: pathIn(read), goingBack: false, shown: false, thrown: false, closedHere: false, key: String(slot.number) };
      waiting.push(w);
      shelved.add(w);
    }
    // Those with something to answer first; what is only said comes last.
    const time = (w: Waiting): string => (w.read.result === 'ok' ? w.read.draft.time : w.read.result === 'damaged' ? '1' : '');
    waiting.sort((a, b) => time(b).localeCompare(time(a)));
    tell();
    soon();
  }

  /** A draft whose file (or the folder its document's Save as opens in) has another name is written again, saying so. */
  async function carry(w: Waiting, move: PathMove): Promise<void> {
    if (w.read.result !== 'ok') return;
    const { draft } = w.read;
    const { over, saveIn } = draft;
    const to = over === null ? (saveIn === undefined ? null : remap(move, saveIn)) : remap(move, draft.path);
    if (to === null) return;
    const next: Draft = over === null ? { ...draft, saveIn: to } : { ...draft, path: to };
    const bytes = await encodeDraft(next);
    if (w.thrown) w.slot = { ...w.slot, bytes };
    else {
      const put = await keeper.shelf.rewrite(w.slot, bytes);
      if (put.result === 'failed') throw put.error;
      // Another running copy wrote it since, or there is no room: it stays as it is, and opens as a page.
      if (put.result !== 'kept') return;
      w.slot = put.slot;
    }
    w.read = { result: 'ok', draft: next };
    if (over !== null) w.path = to;
    // A question that stands says the old name, and was asked of a file that is not there.
    takeDown(w);
    tell();
  }

  /** `w` as a list has it; null when there is nothing to list. */
  async function listedOf(w: Waiting): Promise<Left | null> {
    const { key, path, read } = w;
    const host = (): HTMLElement => panes.focused.host;
    const throwIt = (): void => {
      takeDown(w);
      void inTurn(async () => {
        if (!w.thrown && shelved.has(w)) await throwAway(w, host());
      });
    };
    if (read.result !== 'ok') {
      const newer = read.result === 'newer';
      return { key, path, name: path === null ? 'Unsaved changes' : documentName(path), facts: newer ? 'kept by a newer Marxy, which can read them' : 'damaged, and cannot be read', when: '', answer: null, throwAway: newer ? null : throwIt };
    }
    const { draft } = read;
    const now = draft.over === null ? 'same' : await fileNow(draft, shownIn(w)?.store ?? null);
    const name = nameOf(draft);
    // Of an earlier start, it is emptied when its file is looked at; of this one, it could not be, and is still there to throw away.
    if (now === 'saved') return w.closedHere ? { key, path, name, facts: 'in the file already', when: typedWhen(draft.time), answer: null, throwAway: throwIt } : null;
    const whole = wholeOf(draft);
    const goes = draft.over !== null && now === 'same';
    const label = goes ? 'put back' : whole !== null ? 'open it' : 'open what you typed';
    const run = (): void => {
      if (w.thrown || w.goingBack || !shelved.has(w)) return;
      if (goes) {
        // Asked about again if they cannot go back after all, with why.
        if (!waiting.includes(w)) waiting.push(w);
        w.shown = true;
        return putThemBack(w);
      }
      takeDown(w);
      if (whole !== null) void openWhole(w, draft, whole);
      else void openTyped(w, draft, name, WHY[now as keyof typeof WHY](name));
    };
    return { key, path, name: draft.over === null && draft.label === undefined ? 'A new document' : name, facts: factsOf(draft, now), when: typedWhen(draft.time), answer: { label, run }, throwAway: throwIt };
  }

  const off = deps.onDocument(() => {
    keepWayBack();
    soon();
  });
  const offWritten = onWritten((write) => void inTurn(() => goWhenOff(write)).catch((e: unknown) => console.warn(`marxy: unsaved changes: ${String(e)}`)));
  void inTurn(start)
    .catch((e: unknown) => console.warn(`marxy: unsaved changes could not be looked for: ${String(e)}`))
    .finally(() => (started = true));
  return {
    async moved(move) {
      const done = inTurn(async () => {
        const failures: unknown[] = [];
        for (const w of [...shelved]) await carry(w, move).catch((e: unknown) => failures.push(e));
        soon();
        if (failures.length > 0) throw failures[0];
      });
      // Before the first text nothing has been read, and a rename does not wait for it.
      if (started) return done;
      done.catch((e: unknown) => console.warn(`marxy: unsaved changes did not follow a rename: ${String(e)}`));
    },
    async left() {
      const time = (w: Waiting): string => (w.read.result === 'ok' ? w.read.draft.time : '');
      const about = [...shelved].filter((w) => !w.thrown).sort((a, b) => time(b).localeCompare(time(a)));
      const rows: Left[] = [];
      for (const w of about) {
        const row = await listedOf(w);
        if (row !== null) rows.push(row);
      }
      return rows;
    },
    waits() {
      const about = throwable();
      return { listed: [...shelved].filter((w) => !w.thrown).length, drafts: about.length, bytes: about.reduce((n, w) => n + w.slot.bytes.length, 0) };
    },
    throwAll: () =>
      inTurn(async () => {
        const { gone, errors } = await emptied(throwable());
        for (const w of gone) {
          drop(w);
          shelved.delete(w);
        }
        tell();
        soon();
        return { thrown: gone.length, errors };
      }),
    onLeft(cb) {
      watching.add(cb);
      return () => watching.delete(cb);
    },
    stop() {
      stopped = true;
      off();
      offWritten();
      offUnheld();
      if (wayBack !== null) removeNotice(wayBack.line);
      wayBack = null;
      watching.clear();
      for (const up of standing.values()) removeNotice(up.line);
      standing.clear();
    },
  };
}
