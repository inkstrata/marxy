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
  removedLookFile,
  stateFromToml,
  stateToToml,
  toFile,
  type Look,
  type LookState,
} from '@marxy/theme';
import { dirname, joinPath } from '@marxy/core/src/index-model/paths.ts';
import { failureText, readOrMissing } from '@marxy/core/src/util/read-or-missing.ts';
import type { AppShell } from '../app-types.ts';
import { notify, type NoticeInput } from '../notices/index.ts';
import { noteWritten } from '../theme/written.ts';

type Shell = Pick<AppShell, 'readFile' | 'writeFileAtomic' | 'readDir'> & Partial<Pick<AppShell, 'configPaths'>>;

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
/** A change shown but not yet in the state (the Studio's dial, committed a moment after it moves). */
let held: (() => void) | null = null;
/** A change not yet written: a quit flushes, and with nothing changed it writes no look.toml at all. */
let unwritten = false;
/** look.toml was there but not read (not TOML, unreadable, or naming a look whose file did not read): never written over. */
let unreadable = false;
/** Changes made before look.toml was read: laid over what it says once it is, never replaced by it. */
let early: { readonly base: LookState; next: LookState; on: boolean } | null = null;
/** What each settings file held when Marxy last read or wrote it: a file that holds anything else now was edited by hand. */
const seen = new Map<string, string>();
/** Files already named as changed on disk, so a reader who keeps changing looks is told once. */
const toldChanged = new Set<string>();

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

async function write(path: string, text: string): Promise<void> {
  const s = shell!;
  writing = path.startsWith(`${dir}/`) ? path.slice(dir.length + 1) : path;
  // Only a file that is not there is empty; one that is there and cannot be read is no evidence of a hand edit.
  const read = await readOrMissing(() => s.readFile(path));
  if (read.kind === 'failed') throw read.error;
  const before = read.kind === 'bytes' ? read.bytes : new Uint8Array();
  const after = encoder.encode(text);
  // A file Marxy never saw is taken to have been absent: one made since by hand is not written over either.
  const known = seen.get(path) ?? '';
  if (decoder.decode(before) !== known) {
    // A hand edit made while Marxy runs: the next write would put the state in memory over it with no word.
    if (!toldChanged.has(path)) {
      toldChanged.add(path);
      tell({ kind: 'error', text: `${writing} was changed outside Marxy · it is not written over · restart Marxy to read it, and the look is in force until then` });
    }
    return;
  }
  await s.writeFileAtomic(path, after);
  seen.set(path, text);
  toldChanged.delete(path);
  noteWritten(path, before, after);
}

/** The Studio's commit, run before a flush so a quit keeps the dial it just moved; null lets it go. */
export function holdLookChange(commit: (() => void) | null): void {
  held = commit;
}

/** Writes what has changed now, rather than a moment from now. */
export function flushLooks(): Promise<void> {
  held?.();
  clearTimeout(timer);
  timer = undefined;
  if (shell === null || dir === '' || !unwritten) return pending;
  unwritten = false;
  const snapshot = state;
  const wasOn = on;
  const mine = [...dirtyMine];
  const removed = [...removedMine];
  dirtyMine.clear();
  removedMine.clear();
  pending = pending.then(async () => {
    writing = LOOK_STATE_FILE;
    try {
      for (const id of mine) {
        if (snapshot.mine.some((m) => m.id === id)) await write(joinPath(joinPath(dir, LOOKS_DIR), lookFileName(id)), toFile(snapshot, id));
      }
      for (const id of removed) await write(joinPath(joinPath(dir, LOOKS_DIR), lookFileName(id)), removedLookFile(id));
      if (!unreadable) await write(joinPath(dir, LOOK_STATE_FILE), stateToToml(snapshot, wasOn));
    } catch (e) {
      tell({ kind: 'error', text: `${writing} could not be written · ${e instanceof Error ? e.message : String(e)} · the look is in force until Marxy closes` });
    }
  });
  return pending;
}

/**
 * Reads look.toml and the reader's own looks from the settings folder. Missing, it is a new state, and looks stay off.
 * There and unreadable (or naming an own look whose file is), it is never written this session, and `say` tells once.
 */
export async function loadLooks(from: Shell, say: (n: NoticeInput) => unknown = notify): Promise<void> {
  shell = from;
  tell = say;
  try {
    const paths = from.configPaths ? await from.configPaths() : null;
    dir = paths ? dirname(paths.config) : '';
  } catch {
    dir = '';
  }
  const mine: Look[] = [];
  seen.clear();
  toldChanged.clear();
  /** Own looks whose file is there but did not read or parse: look.toml's word on them is kept as written. */
  const broken = new Map<string, string>();
  let text: string | null = null;
  let error: string | null = null;
  if (dir !== '') {
    try {
      for (const stat of await from.readDir(joinPath(dir, LOOKS_DIR))) {
        const name = stat.path.slice(stat.path.lastIndexOf('/') + 1);
        if (stat.isDir || !name.endsWith('.look.toml')) continue;
        const id = name.slice(0, -'.look.toml'.length);
        const read = await readOrMissing(() => from.readFile(stat.path));
        if (read.kind === 'failed') broken.set(id, `${LOOKS_DIR}/${name} could not be read · ${failureText(read.error)}`);
        if (read.kind !== 'bytes') continue;
        const body = decoder.decode(read.bytes);
        seen.set(stat.path, body);
        const look = fromFile(id, body);
        if (look) mine.push(look);
        else if (lookFileError(body) !== null) broken.set(id, `${LOOKS_DIR}/${name} could not be read · ${lookFileError(body)}`);
      }
    } catch {
      /* no looks folder yet */
    }
    const read = await readOrMissing(() => from.readFile(joinPath(dir, LOOK_STATE_FILE)));
    if (read.kind === 'bytes') text = decoder.decode(read.bytes);
    if (read.kind !== 'failed') seen.set(joinPath(dir, LOOK_STATE_FILE), text ?? '');
    if (read.kind === 'failed') error = `${LOOK_STATE_FILE} could not be read · ${failureText(read.error)}`;
  }
  if (text !== null) {
    const parseError = lookFileError(text);
    if (parseError !== null) error = `${LOOK_STATE_FILE} could not be read · ${parseError}`;
    // Read without a look it names, the state would fall back to the default look and drop that look's tweaks on the next
    // write. Any mention counts: keeping a file that did not need keeping costs nothing.
    else for (const [id, why] of broken) if (text.includes(id)) error ??= why;
  }
  unreadable = error !== null;
  if (error !== null) say({ kind: 'error', text: `${error} · the theme paints the page, and ${LOOK_STATE_FILE} is not written over until it reads` });
  state = text === null ? { ...defaultLookState(), mine } : stateFromToml(text, mine);
  on = text !== null && lookFileOn(text);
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
