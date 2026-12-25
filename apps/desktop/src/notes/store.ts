// Margin notes kept beside the files, never in them: one sidecar, notes.json in Marxy's data folder,
// keyed by each file's path. Read once when first asked, written a moment after a change. A file that is there but cannot be read is left as it
// is and nothing is written over it this session; one that is not notes is kept as `.bad-<ms>` first, and then replaced. Notes follow their line through edits and outside changes (`followLines`).
// A scratch document's notes are kept in memory only, and go with it to the path a Save As gives it.
import { normalizePath } from '@marxy/core/src/index-model/paths.ts';
import { setAsideAndRestart, writeStateFile } from '@marxy/core/src/position/state-file.ts';
import type { AppHandle } from '../app-types.ts';
import { lands, moveMap, remap, type PathMove } from '../files/moved.ts';
import { onChangesSummary, storeFor } from '../changes/state.ts';
import { isUntitled } from '../document/untitled.ts';
import { followLines, linesOf, sameSpot, type Note } from './anchor.ts';

const FILE = 'notes.json';
const WRITE_DELAY_MS = 400;

type NotesShell = Pick<AppHandle['shell'], 'can' | 'readFile' | 'writeFileAtomic' | 'configPaths'>;

let shell: NotesShell | null = null;
let notes = new Map<string, readonly Note[]>();
let loading: Promise<void> | null = null;
/** notes.json was read, or is not there yet: only then may it be written. */
let reached = false;
let readOnly = false;
/** The lines each noted file had when its notes last followed it: what the next change is measured against. */
const seen = new Map<string, readonly string[]>();
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<(path: string) => void>();
const moveListeners = new Set<(move: PathMove) => void>();
/** Moves carried before notes.json could be read: what it holds is carried by them when it is. */
let missed: PathMove[] = [];
/** The move being carried, until it is said again: the store's own rename, heard meanwhile, finds the notes at the new name already. */
let carried: PathMove | null = null;

const dataFile = async (): Promise<string | null> => {
  const paths = shell?.can.ownFolder ? await shell.configPaths() : null;
  return paths && paths.data !== '' ? `${paths.data.replace(/[\\/]+$/, '')}/${FILE}` : null;
};

function isNote(n: unknown): n is Note {
  if (n === null || typeof n !== 'object') return false;
  const o = n as Record<string, unknown>;
  return Number.isInteger(o.l0) && Number.isInteger(o.l1) && typeof o.key === 'string' && typeof o.text === 'string';
}

/** The notes as notes.json holds them; throws on a file that is not one. */
export function parseNotesFile(text: string): Map<string, Note[]> {
  const raw = JSON.parse(text) as { version?: unknown; files?: unknown };
  if (raw.version !== 1 || raw.files === null || typeof raw.files !== 'object') throw new Error('not a notes file');
  const out = new Map<string, Note[]>();
  for (const [path, list] of Object.entries(raw.files as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const kept = list.filter(isNote).map((n) => ({ l0: n.l0, l1: n.l1, key: n.key, text: n.text, ...(typeof n.address === 'string' ? { address: n.address } : {}) }));
    if (kept.length === 0) continue;
    // Builds before the shell spelled Windows paths with slashes kept backslash keys: two spellings of one file merge, each note once.
    const key = isUntitled(path) ? path : normalizePath(path);
    const had = out.get(key) ?? [];
    out.set(key, [...had, ...kept.filter((n) => !had.some((h) => h.key === n.key))]);
  }
  return out;
}

export function formatNotesFile(all: ReadonlyMap<string, readonly Note[]>): string {
  const files: Record<string, readonly Note[]> = {};
  for (const [path, list] of [...all].sort(([a], [b]) => a.localeCompare(b))) if (list.length > 0 && !isUntitled(path)) files[path] = list;
  return `${JSON.stringify({ version: 1, files }, null, 2)}\n`;
}

const notFound = (e: unknown): boolean => (e as { code?: string } | null)?.code === 'not-found';

function load(): Promise<void> {
  if (!shell) return Promise.resolve();
  loading ??= (async () => {
    if (!shell) return;
    let bytes: Uint8Array;
    try {
      const file = await dataFile();
      if (!file) return;
      try {
        bytes = await shell.readFile(file);
      } catch (e) {
        if (!notFound(e)) throw e;
        reached = true;
        return;
      }
    } catch (e) {
      // Not read, and not taken for empty: the next load tries again, and nothing is written over the file meanwhile.
      loading = null;
      console.warn(`marxy: ${FILE} could not be read yet: ${String(e)}`);
      return;
    }
    reached = true;
    let read: Map<string, Note[]>;
    try {
      read = parseNotesFile(new TextDecoder().decode(bytes));
    } catch {
      // Not notes: kept beside the file first, and only then may notes written this session replace it.
      const file = await dataFile().catch(() => null);
      if (!file) return;
      const kept = await setAsideAndRestart(shell, file, bytes, null, FILE);
      readOnly = !kept;
      return;
    }
    for (const move of missed) moveMap(read, move, bothLists, 'keep');
    missed = [];
    for (const [path, list] of read) if (!notes.has(path) && !isUntitled(path)) notes.set(path, list);
  })();
  return loading;
}

async function write(): Promise<void> {
  clearTimeout(timer);
  await load();
  const file = await dataFile().catch(() => null);
  if (!file || !shell || readOnly || !reached) return;
  // A refusal is said once and the next change writes again.
  await writeStateFile(shell, file, new TextEncoder().encode(formatNotesFile(notes)), FILE);
}

const tell = (path: string): void => {
  for (const cb of [...listeners]) cb(path);
};

export const notesFor = (path: string): readonly Note[] => notes.get(path) ?? [];

/** Every file that has notes, with them: what a list of all the notes reads. Not to be changed: `setNotes` changes them. */
export const allNotes = (): ReadonlyMap<string, readonly Note[]> => notes;

/** The notes of `path` now; they are written to the sidecar a moment later. */
export function setNotes(path: string, next: readonly Note[]): void {
  if (next.length === 0) notes.delete(path);
  else notes.set(path, next);
  if (next.length > 0 && !seen.has(path)) {
    const text = storeFor(path)?.snapshot().buffer.text;
    if (text !== undefined) seen.set(path, linesOf(text));
  }
  tell(path);
  clearTimeout(timer);
  timer = setTimeout(() => void write(), WRITE_DELAY_MS);
}

/** `cb` hears the path whose notes changed; returns the off switch. */
export function onNotes(cb: (path: string) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** `cb` hears a file or folder move once its notes are at the new path, before anything is drawn: for an edit of a note still open. */
export function onNotesMoved(cb: (move: PathMove) => void): () => void {
  moveListeners.add(cb);
  return () => moveListeners.delete(cb);
}

/** Two lists that meet under one name: every note of both, one that is in both once, in the order of their lines (the margin stacks them as listed). */
const bothLists = (moved: readonly Note[], there: readonly Note[]): Note[] =>
  [...there, ...moved.filter((n) => !there.some((t) => sameSpot(t, n) && t.text === n.text))].sort((a, b) => a.l0 - b.l0);

/**
 * The notes of `from` are about to join those `path` has: these are found in the text that comes, which is `from`'s, first by
 * the lines it had when its notes last followed it, else by their own line when the page is next read.
 */
function readyToJoin(path: string, from: string): void {
  const there = notes.get(path);
  if (!there || !notes.has(from)) return;
  const lines = seen.get(from);
  if (lines) notes.set(path, followLines(there, seen.get(path) ?? null, lines));
  else seen.delete(path);
}

/**
 * A file or folder moved: the notes on it go with it, and join any the new name has: a revised draft moved over a noted file
 * is an ordinary thing to do, and a note is the reader's own words, with no other copy. The whole of notes.json is written a moment later in one atomic write, so
 * one that is refused leaves them on disk under the old name, and here under the new one for the next write.
 */
async function moved(move: PathMove): Promise<void> {
  await load();
  if (!reached) missed.push(move);
  for (const path of [...notes.keys()]) {
    const from = lands(move, path) ? remap({ ...move, from: move.to, to: move.from }, path) : null;
    if (from !== null) readyToJoin(path, from);
  }
  moveMap(seen, move, (lines, there) => (move.again === true ? there : lines), 'keep');
  const touched = moveMap(notes, move, bothLists, 'keep');
  carried = move.again === true ? null : move;
  for (const cb of [...moveListeners]) cb(move);
  if (touched.length === 0) return;
  for (const path of new Set(touched)) tell(path);
  clearTimeout(timer);
  timer = setTimeout(() => void write(), WRITE_DELAY_MS);
}

/** Settles once notes.json has been read. */
export const notesLoaded = (): Promise<void> => load();

/** Writes now what is waiting to be written. */
export const flushNotes = (): Promise<void> => write();

/** The notes of `path` against its text now: moved to their lines again when the text moved under them. */
function follow(path: string, movedFrom?: string): void {
  if (movedFrom !== undefined && movedFrom !== path && !(carried?.from === movedFrom && carried.to === path)) {
    const took = notes.get(movedFrom);
    const lines = seen.get(movedFrom);
    readyToJoin(path, movedFrom);
    seen.delete(movedFrom);
    if (lines) seen.set(path, lines);
    if (took) {
      notes.delete(movedFrom);
      tell(movedFrom);
      setNotes(path, bothLists(took, notes.get(path) ?? []));
    }
  }
  const list = notes.get(path);
  const store = storeFor(path);
  if (!list || !store) {
    seen.delete(path);
    return;
  }
  const lines = linesOf(store.snapshot().buffer.text);
  const moved = followLines(list, seen.get(path) ?? null, lines);
  seen.set(path, lines);
  if (moved !== list) setNotes(path, moved);
}

export function installNotesStore(handle: AppHandle): () => void {
  shell = handle.shell;
  void load().then(() => {
    for (const path of notes.keys()) {
      follow(path);
      tell(path);
    }
  });
  const offMoved = handle.panes().moved.register('margin notes', moved, () => notes.keys());
  const offChanges = onChangesSummary(follow);
  return () => {
    offMoved();
    offChanges();
  };
}
