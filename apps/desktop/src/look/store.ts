// The reader's looks for the window: the state the look engine resolves from, read from and
// written to the settings folder beside config.toml, as other settings are. `look.toml` holds which look, how night is
// decided, lean back, the rules' switches, rules and changes of the reader's own; `looks/<id>.look.toml` holds each look of
// their own in the form they can read. Until look.toml says looks are on, the theme config.toml names paints the page as
// it always has, and nothing here touches it.
import {
  LOOKS_DIR,
  LOOK_STATE_FILE,
  defaultLookState,
  fromFile,
  layOver,
  lookFileError,
  lookFileName,
  lookFileOn,
  sameParts,
  removedLookFile,
  stateFromToml,
  stateToToml,
  toFile,
  type Look,
  type LookState,
} from '@marxy/theme';
import { dirname, joinPath } from '@marxy/core/src/index-model/paths.ts';
import { failureText, readOrMissing } from '@marxy/core/src/util/read-or-missing.ts';
import type { AppShell, OwnFolderShell } from '../app-types.ts';
import { notify, type NoticeInput } from '../notices/index.ts';
import { noteWritten } from '../theme/written.ts';

type Shell = Pick<AppShell, 'readFile' | 'writeFileAtomic' | 'readDir'> & OwnFolderShell;

const encoder = new TextEncoder();
const decoder = new TextDecoder();
/** A burst of changes (a dial dragged) is written once, this long after the last. */
const WRITE_AFTER_MS = 400;

let state: LookState = defaultLookState();
let on = false;
let loaded = false;
let shell: Shell | null = null;
let tell: (n: NoticeInput) => unknown = notify;
let dir = '';
let timer: ReturnType<typeof setTimeout> | undefined;
let pending: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
/** Looks of the reader's own whose file has not been written since they changed. */
const dirtyMine = new Set<string>();
const removedMine = new Set<string>();
/** A change shown but not yet in the state (a dial of Look's, committed a moment after it moves). */
let held: LookHold | null = null;
/** A change not yet written: a quit flushes, and with nothing changed it writes no look.toml at all. */
let unwritten = false;
/** look.toml was there but not read (not TOML, unreadable, or naming a look whose file did not read): never written over. */
let unreadable = false;
/** The state look.toml and the look files gave when Marxy last read or wrote them: what is not in it is the reader's since. */
let filed: { readonly state: LookState; readonly on: boolean } = { state, on };
/** Files that do not read as they are, by what they hold (or why not): each is said once, and none is written over. */
const bad = new Map<string, string>();
/** Changes made before look.toml was read: laid over what it says once it is, never replaced by it. */
let early: { readonly base: LookState; next: LookState; on: boolean } | null = null;
/** What each settings file held when Marxy last read or wrote it: a file that holds anything else now was edited by hand. */
const seen = new Map<string, string>();

export const lookState = (): LookState => state;
/** Whether the looks paint the page now. */
export const looksOn = (): boolean => on;
export const looksLoaded = (): boolean => loaded;

export function onLookChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function changed(): void {
  for (const cb of [...listeners]) cb();
}

/**
 * The state becomes `next`, and the looks paint the page (a change made through a look is a choice of looks). Written
 * a moment later; `mine` names a look of the reader's own whose file is to be written again.
 */
export function setLookState(next: LookState, opts: { readonly mine?: string; readonly removed?: string; readonly on?: boolean } = {}): void {
  if (!loaded) early = { base: early?.base ?? state, next, on: opts.on ?? true };
  state = next;
  on = opts.on ?? true;
  if (opts.mine) {
    dirtyMine.add(opts.mine);
    removedMine.delete(opts.mine);
  }
  if (opts.removed) {
    removedMine.add(opts.removed);
    dirtyMine.delete(opts.removed);
  }
  changed();
  schedule();
}

/** The theme config.toml names paints the page again; the looks are kept for when they are wanted. */
export function turnLooksOff(): void {
  if (!on) return;
  on = false;
  if (early) early.on = false;
  changed();
  schedule();
}

function schedule(): void {
  unwritten = true;
  if (shell === null || dir === '') return;
  clearTimeout(timer);
  timer = setTimeout(() => void flushLooks(), WRITE_AFTER_MS);
}

/** The file `write` is on, so a refusal names that file and not look.toml for every one. */
let writing = LOOK_STATE_FILE;

/** Writes `text` at `path`; false when the file is not what Marxy last knew it to be, which is left as it is. */
async function write(path: string, text: string): Promise<boolean> {
  const s = shell!;
  writing = path.startsWith(`${dir}/`) ? path.slice(dir.length + 1) : path;
  // Only a file that is not there is empty; one that is there and cannot be read is no evidence of a hand edit.
  const read = await readOrMissing(() => s.readFile(path));
  if (read.kind === 'failed') throw read.error;
  const before = read.kind === 'bytes' ? read.bytes : new Uint8Array();
  const after = encoder.encode(text);
  // A file Marxy never saw is taken to have been absent: one made since by hand is not written over either.
  const known = seen.get(path) ?? '';
  // An edit made since the files were read a moment ago: taken when it is heard, and what is to be written waits for it.
  if (decoder.decode(before) !== known) {
    unwritten = true;
    return false;
  }
  await s.writeFileAtomic(path, after);
  seen.set(path, text);
  noteWritten(path, before, after);
  return true;
}

/** What a session of Look's gives the store: its commit, run before a flush so a quit keeps the dial it just moved, and what is told of an edit made in the files. */
export interface LookHold {
  readonly commit: () => void;
  /** The files' state was `from` and is `to` now, by another hand. */
  readonly edited?: (from: { readonly state: LookState; readonly on: boolean }, to: { readonly state: LookState; readonly on: boolean }) => void;
}
export function holdLookChange(hold: LookHold | null): void {
  held = hold;
}

/** Writes what has changed now, rather than a moment from now. */
export function flushLooks(): Promise<void> {
  held?.commit();
  clearTimeout(timer);
  timer = undefined;
  if (shell === null || dir === '' || !unwritten) return pending;
  pending = pending.then(async () => {
    writing = LOOK_STATE_FILE;
    try {
      // An edit made in the files is taken before anything is written over them.
      if (loaded) await takeFiles('write');
      if (!unwritten) return;
      unwritten = false;
      const snapshot = state;
      const wasOn = on;
      const mine = [...dirtyMine];
      const removed = [...removedMine];
      dirtyMine.clear();
      removedMine.clear();
      // `filed` is what a file says as soon as its own write is done, whatever has changed here since.
      for (const id of mine) {
        if (!snapshot.mine.some((m) => m.id === id)) continue;
        const text = toFile(snapshot, id);
        if (await write(lookPath(id), text)) fileMine(id, fromFile(id, text));
        else dirtyMine.add(id);
      }
      for (const id of removed) {
        if (await write(lookPath(id), removedLookFile(id))) fileMine(id, null);
        else removedMine.add(id);
      }
      // Kept for when the file reads again.
      if (unreadable) {
        unwritten = true;
        return;
      }
      const text = stateToToml(snapshot, wasOn);
      if (await write(statePath(), text)) filed = { state: stateFromToml(text, filed.state.mine), on: wasOn };
    } catch (e) {
      tell({ kind: 'error', text: `${writing} could not be written · ${e instanceof Error ? e.message : String(e)} · the look is in force until Marxy closes` });
    }
  });
  return pending;
}

/** The file of the reader's own look `id` holds `look` now; null when it is set aside. */
function fileMine(id: string, look: Look | null): void {
  const others = filed.state.mine.filter((m) => m.id !== id);
  filed = { ...filed, state: { ...filed.state, mine: look === null ? others : [...others, look] } };
}

const statePath = (): string => joinPath(dir, LOOK_STATE_FILE);
const lookPath = (id: string): string => joinPath(joinPath(dir, LOOKS_DIR), lookFileName(id));

/** What the files hold: look.toml's text (null when there is none), the reader's own looks, and what does not read. */
interface Files {
  readonly text: string | null;
  readonly mine: Look[];
  /** Each file read, by path. */
  readonly bodies: Map<string, string>;
  /** Own looks whose file is there but did not read or parse, by id, with why. */
  readonly broken: Map<string, string>;
  /** Why look.toml did not read, or null. */
  readonly error: string | null;
  /** The files that could not be read at all, by path: they say nothing now. */
  readonly shut: Set<string>;
}

/** A file that held something and is there with nothing in it says nothing: it was cut short, not written so. */
const emptied = (path: string, body: string): boolean => body.trim() === '' && (seen.get(path) ?? '').trim() !== '';

async function readFiles(from: Shell): Promise<Files> {
  const mine: Look[] = [];
  const bodies = new Map<string, string>();
  const broken = new Map<string, string>();
  const shut = new Set<string>();
  try {
    for (const stat of await from.readDir(joinPath(dir, LOOKS_DIR))) {
      const name = stat.path.slice(stat.path.lastIndexOf('/') + 1);
      if (stat.isDir || !name.endsWith('.look.toml')) continue;
      const id = name.slice(0, -'.look.toml'.length);
      const read = await readOrMissing(() => from.readFile(stat.path));
      if (read.kind === 'failed') {
        broken.set(id, `${LOOKS_DIR}/${name} could not be read · ${failureText(read.error)}`);
        shut.add(stat.path);
      }
      if (read.kind !== 'bytes') continue;
      const body = decoder.decode(read.bytes);
      bodies.set(stat.path, body);
      if (emptied(stat.path, body)) {
        broken.set(id, `${LOOKS_DIR}/${name} could not be read · it is empty`);
        continue;
      }
      const look = fromFile(id, body);
      if (look) mine.push(look);
      else if (lookFileError(body) !== null) broken.set(id, `${LOOKS_DIR}/${name} could not be read · ${lookFileError(body)}`);
    }
  } catch {
    /* no looks folder yet */
  }
  const read = await readOrMissing(() => from.readFile(statePath()));
  const text = read.kind === 'bytes' ? decoder.decode(read.bytes) : null;
  if (text !== null) bodies.set(statePath(), text);
  if (read.kind === 'failed') shut.add(statePath());
  const why = read.kind === 'failed' ? failureText(read.error) : text === null ? null : emptied(statePath(), text) ? 'it is empty' : lookFileError(text);
  return { text, mine, bodies, broken, shut, error: why === null ? null : `${LOOK_STATE_FILE} could not be read · ${why}` };
}

/** How long a file that does not read is left to the program that is writing it before it is looked at again. */
const AGAIN_MS = 400;
let again: ReturnType<typeof setTimeout> | undefined;

/** A file of the looks may have been changed by another program: what it says is taken, after any write under way. */
export function lookFilesChanged(when: 'heard' | 'again' = 'heard'): Promise<void> {
  clearTimeout(again);
  if (shell === null || dir === '') return pending;
  pending = pending.then(() => (loaded ? takeFiles(when) : undefined)).catch((e: unknown) => console.warn(`marxy: the looks were not read again: ${String(e)}`));
  return pending;
}

/**
 * Takes an edit made in the files since Marxy last read or wrote them. What the edit says wins, and a change of the
 * reader's not yet written is kept where the files say nothing new. A file that does not read, or is emptied, may be half
 * saved: it is looked at once more, and after that the look last read stands, the file is said once, and it is not written
 * over until it reads. A look.toml that is gone for good is a new state, as at launch, and that is said.
 */
async function takeFiles(when: 'heard' | 'again' | 'write'): Promise<void> {
  const files = await readFiles(shell!);
  // The write finds a file that is held shut, and says so.
  if (when === 'write' && files.shut.size > 0) return;
  const news = new Set<string>();
  for (const [path, body] of files.bodies) if (body !== (bad.get(path) ?? seen.get(path) ?? '')) news.add(path);
  for (const path of [...seen.keys(), ...bad.keys()]) if ((seen.get(path) || bad.has(path)) && !files.bodies.has(path) && !files.shut.has(path)) news.add(path);
  for (const path of files.shut) if (!bad.has(path)) news.add(path);
  if (news.size === 0) return;
  const brokenAt = new Map([...files.broken].map(([id, why]) => [lookPath(id), why]));
  if (files.error !== null) brokenAt.set(statePath(), files.error);
  if (when !== 'again' && [...news].some((path) => brokenAt.has(path) || (files.bodies.get(path) ?? '') === '')) {
    again = setTimeout(() => void lookFilesChanged('again'), AGAIN_MS);
    return;
  }

  for (const path of news) {
    const body = files.bodies.get(path) ?? '';
    const why = brokenAt.get(path);
    if (why === undefined) {
      if (path === statePath() && files.text === null) tell({ kind: 'info', text: `${LOOK_STATE_FILE} is gone · the looks are as new, and the theme paints the page` });
      bad.delete(path);
      seen.set(path, body);
      continue;
    }
    bad.set(path, body);
    tell({ kind: 'error', text: `${why} · the look as it was last read stands, and the file is not written over until it reads` });
  }
  // A look whose file does not read now is the one it last gave; one taken out a moment ago stays out.
  const kept = state.mine.filter((m) => files.broken.has(m.id));
  const mine = [...files.mine, ...kept].filter((m) => !removedMine.has(m.id));
  const lost = [...files.broken.keys()].some((id) => !kept.some((m) => m.id === id) && (files.text ?? '').includes(id));
  unreadable = files.error !== null || lost;
  const from = filed;
  const to = unreadable
    ? { state: { ...filed.state, mine }, on: filed.on }
    : { state: files.text === null ? { ...defaultLookState(), mine } : stateFromToml(files.text, mine), on: files.text !== null && lookFileOn(files.text) };
  for (const id of [...dirtyMine]) {
    if (!news.has(lookPath(id)) || files.broken.has(id)) continue;
    // The file gives the same look, in other letters: the change made here is still to be written.
    if (sameParts(files.mine.find((m) => m.id === id), filed.state.mine.find((m) => m.id === id))) continue;
    dirtyMine.delete(id);
    tell({ kind: 'info', text: `${LOOKS_DIR}/${lookFileName(id)} was changed outside Marxy · the look is as the file says, not as it was changed here a moment ago` });
  }
  filed = to;
  state = unwritten ? layOver(state, from.state, to.state) : to.state;
  if (!unwritten || to.on !== from.on) on = to.on;
  held?.edited?.(from, to);
  // Nothing of the reader's is left to write: the file stays as it was written by hand, to the letter.
  if (unwritten && dirtyMine.size === 0 && removedMine.size === 0 && stateToToml(state, on) === stateToToml(to.state, to.on)) unwritten = false;
  changed();
  if (unwritten && when !== 'write') schedule();
}

/**
 * Reads look.toml and the reader's own looks from the settings folder. Missing, it is a new state, and looks stay off.
 * There and unreadable (or naming an own look whose file is), it is not written until it reads, and `say` tells once.
 */
export async function loadLooks(from: Shell, say: (n: NoticeInput) => unknown = notify): Promise<void> {
  shell = from;
  tell = say;
  clearTimeout(again);
  try {
    dir = from.can.ownFolder ? dirname((await from.configPaths()).config) : '';
  } catch {
    dir = '';
  }
  seen.clear();
  bad.clear();
  const { text, mine, bodies, broken, shut, error: stateError }: Files =
    dir === '' ? { text: null, mine: [], bodies: new Map(), broken: new Map(), shut: new Set(), error: null } : await readFiles(from);
  for (const path of shut) bad.set(path, '');
  for (const id of broken.keys()) bad.set(lookPath(id), bodies.get(lookPath(id)) ?? '');
  if (stateError !== null) bad.set(statePath(), text ?? '');
  for (const [path, body] of bodies) if (!bad.has(path)) seen.set(path, body);
  // Read without a look it names, the state would fall back to the default look and drop that look's tweaks on the next
  // write. Any mention counts: keeping a file that did not need keeping costs nothing.
  const error = stateError ?? [...broken].find(([id]) => text?.includes(id))?.[1] ?? null;
  unreadable = error !== null;
  if (error !== null) say({ kind: 'error', text: `${error} · the theme paints the page, and ${LOOK_STATE_FILE} is not written over until it reads` });
  state = text === null ? { ...defaultLookState(), mine } : stateFromToml(text, mine);
  on = text !== null && lookFileOn(text);
  filed = { state, on };
  loaded = true;
  if (early) {
    state = layOver(state, early.base, early.next);
    on = early.on;
    early = null;
    schedule();
  }
  changed();
}

/** The settings folder the looks are kept in, for a page that says where ('' when there is none). */
export const looksFolder = (): string => dir;
