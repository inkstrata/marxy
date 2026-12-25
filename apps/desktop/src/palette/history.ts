// history.json load/save for palette MRU, pins, and recent roots.

import { INDEX_LIMITS } from '@marxy/core';
import { dirname, normalizePath } from '@marxy/core/src/index-model/paths.ts';
import { setAsideAndRestart, writeStateFile } from '@marxy/core/src/position/state-file.ts';
import { isNotFound } from '@marxy/core/src/position/storage.ts';
import type { AppShell } from '../app.ts';
import { remap, type PathMove } from '../files/moved.ts';
import { adoptHistory, moveInSession, recordOpen, setPaletteHydration, togglePin, type PaletteSession } from './session.ts';

export const HISTORY_FILE_VERSION = 1;
export const HISTORY_OPENS_CAP = 500;

export interface HistoryOpen {
  readonly path: string;
  readonly at: number;
}

export interface HistoryEnvelope {
  readonly version: number;
  readonly opens: readonly HistoryOpen[];
  readonly pins: readonly string[];
  readonly recentRoots: readonly string[];
}

type HistoryIo = Pick<AppShell, 'readFile' | 'writeFileAtomic'> & Required<Pick<AppShell, 'configPaths'>>;

export function emptyHistoryEnvelope(): HistoryEnvelope {
  return { version: HISTORY_FILE_VERSION, opens: [], pins: [], recentRoots: [] };
}

export function parseHistoryFile(bytes: Uint8Array): {
  readonly envelope: HistoryEnvelope;
  readonly quarantine: boolean;
} {
  const fresh = emptyHistoryEnvelope();
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { envelope: fresh, quarantine: true };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { envelope: fresh, quarantine: true };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { envelope: fresh, quarantine: true };
  }
  const version = (parsed as { version?: unknown }).version;
  if (typeof version !== 'number') {
    return { envelope: fresh, quarantine: true };
  }
  const opensRaw = (parsed as { opens?: unknown }).opens;
  const pinsRaw = (parsed as { pins?: unknown }).pins;
  const rootsRaw = (parsed as { recentRoots?: unknown }).recentRoots;
  const opens: HistoryOpen[] = [];
  if (Array.isArray(opensRaw)) {
    for (const item of opensRaw) {
      if (typeof item !== 'object' || item === null) continue;
      const path = (item as { path?: unknown }).path;
      const at = (item as { at?: unknown }).at;
      // Normalised here and below: builds before the shell spelled Windows paths with slashes kept backslashes.
      if (typeof path === 'string' && typeof at === 'number') opens.push({ path: normalizePath(path), at });
    }
  }
  const paths = (raw: unknown): string[] =>
    Array.isArray(raw) ? [...new Set(raw.filter((p): p is string => typeof p === 'string').map((p) => (p === '' ? p : normalizePath(p))))] : [];
  const pins = paths(pinsRaw);
  const recentRoots = paths(rootsRaw);
  const cappedOpens = opens.slice(-HISTORY_OPENS_CAP);
  const cappedRoots = recentRoots.slice(0, INDEX_LIMITS.recentRoots);
  const envelopeVersion = version > HISTORY_FILE_VERSION ? version : HISTORY_FILE_VERSION;
  return {
    envelope: {
      version: envelopeVersion,
      opens: cappedOpens,
      pins: [...pins],
      recentRoots: cappedRoots,
    },
    quarantine: false,
  };
}

export function serializeHistoryFile(envelope: HistoryEnvelope): Uint8Array {
  const body = JSON.stringify(envelope, null, 2);
  return new TextEncoder().encode(`${body}\n`);
}

export function sessionFromHistory(envelope: HistoryEnvelope, fallbackRoot: string): PaletteSession {
  let session = emptySessionUncached(fallbackRoot);
  if (envelope.recentRoots.length > 0) {
    session = { ...session, currentRoot: envelope.recentRoots[0]!, recentRoots: [...envelope.recentRoots] };
  }
  session = { ...session, pinned: [...envelope.pins] };
  // Newest first; the file order breaks a tie, so two opens in one millisecond keep their order.
  const sortedOpens = envelope.opens
    .map((open, index) => ({ open, index }))
    .sort((a, b) => b.open.at - a.open.at || b.index - a.index)
    .map(({ open }) => open);
  const seen = new Set<string>();
  const mru: string[] = [];
  const readAt: Record<string, number> = {};
  for (const open of sortedOpens) {
    if (seen.has(open.path)) continue;
    seen.add(open.path);
    mru.push(open.path);
    readAt[open.path] = open.at;
  }
  session = { ...session, mru, readAt };
  const history = envelope.opens.map((o) => o.path);
  session = { ...session, history, historyIndex: history.length > 0 ? history.length - 1 : -1 };
  return session;
}

export function historyFromSession(session: PaletteSession): HistoryEnvelope {
  const opens: HistoryOpen[] = [];
  const now = Date.now();
  for (let i = session.history.length - 1; i >= 0; i--) {
    const path = session.history[i];
    if (path === undefined) continue;
    // The real time of the last open (so a path opened twice repeats its latest time, which is
    // not monotonic down the list; the order is the file order); a path with no recorded time keeps the synthetic value.
    opens.unshift({ path, at: session.readAt[path] ?? now - (session.history.length - 1 - i) });
  }
  for (const path of session.mru) {
    if (!opens.some((o) => o.path === path)) opens.unshift({ path, at: session.readAt[path] ?? now });
  }
  const capped = opens.slice(-HISTORY_OPENS_CAP);
  return {
    version: HISTORY_FILE_VERSION,
    opens: capped,
    pins: session.pinned.filter((path) => path.length > 0),
    recentRoots: session.recentRoots.slice(0, INDEX_LIMITS.recentRoots),
  };
}

function emptySessionUncached(currentRoot: string): PaletteSession {
  return {
    pinned: [],
    mru: [],
    history: [],
    historyIndex: -1,
    currentRoot,
    recentRoots: [currentRoot],
    readAt: {},
  };
}

/** A debounced write 1 s after the last open, so a crash keeps the history (the quit flush stays). */
export const HISTORY_WRITE_DEBOUNCE_MS = 1000;

let historyIo: HistoryIo | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;
/** The debounced save currently on its way to disk, so the quit flush can wait for it. */
let inFlight: Promise<void> | null = null;

function cancelScheduledWrite(): void {
  if (writeTimer !== null) clearTimeout(writeTimer);
  writeTimer = null;
}

function scheduleWrite(): void {
  if (historyIo === null) return;
  cancelScheduledWrite();
  const timer = setTimeout(() => {
    writeTimer = null;
    const io = historyIo;
    const session = sessionMirror;
    if (io === null || session === null) return;
    const save = savePaletteHistory(io, session)
      .catch(() => undefined)
      .finally(() => {
        if (inFlight === save) inFlight = null;
      });
    inFlight = save;
  }, HISTORY_WRITE_DEBOUNCE_MS);
  // A pending write must not keep a Node process (tests) alive.
  (timer as { unref?: () => void }).unref?.();
  writeTimer = timer;
}

/** history.json was read, or found missing: until then it is never written, so a file not yet read is never replaced. */
let historyRead = false;
/** Written by a newer Marxy, or there but not readable: never written this session. */
let historyReadOnly = false;
let sessionMirror: PaletteSession | null = null;
const pendingPinPaths: string[] = [];

export function resetPaletteHistoryMirror(): void {
  sessionMirror = null;
  historyRead = false;
  historyReadOnly = false;
  historyIo = null;
  inFlight = null;
  cancelScheduledWrite();
  pendingPinPaths.length = 0;
}

/** Pin a path for the next quit flush; `session` is the live palette session (togglePin is applied at flush). */
export function pinDocumentOnPaletteSession(session: PaletteSession, path: string): void {
  if (path.length === 0) return;
  void session;
  pendingPinPaths.push(path);
}

/**
 * A file or folder moved: the mirror kept for history.json and the pins waiting for the quit flush follow it. The mounted
 * palette's own session is moved by its controller (`moved`), which the mount registers beside this.
 */
export function moveInHistory(move: PathMove): void {
  if (sessionMirror) {
    const next = moveInSession(sessionMirror, move);
    if (next !== sessionMirror) {
      sessionMirror = next;
      scheduleWrite();
    }
  }
  pendingPinPaths.forEach((path, i) => {
    pendingPinPaths[i] = remap(move, path) ?? path;
  });
}

/** The files history.json is about to be written with: known before the palette is up. */
export const historyPaths = (): readonly string[] => (sessionMirror ? [...sessionMirror.mru, ...sessionMirror.pinned] : []);

let openListener: ((path: string, root: string) => void) | undefined;

/** The palette's ear for every open the app records, whatever route it came by. One listener. */
export function setOpenListener(cb: ((path: string, root: string) => void) | undefined): void {
  openListener = cb;
}

/**
 * App opens (argv, reload, palette) merge into the mirror saved beside the palette session on quit.
 * `root` is the document's repository root (the index service's `rootFor`), not its directory.
 */
export function trackDocumentOpen(path: string, root: string = dirname(path)): void {
  openListener?.(path, root);
  const base = sessionMirror ?? emptySessionUncached(root);
  sessionMirror = recordOpen(base, path, root);
  scheduleWrite();
}

function mergeSessions(disk: PaletteSession, palette: PaletteSession): PaletteSession {
  let session = disk;
  for (const path of palette.mru) {
    if (!session.mru.includes(path)) session = recordOpen(session, path, undefined, palette.readAt[path]);
  }
  // A back/forward stamp on a path the mirror already knows still counts: keep the later time.
  const readAt: Record<string, number> = { ...session.readAt };
  for (const [path, at] of Object.entries(palette.readAt)) {
    if (at > (readAt[path] ?? 0)) readAt[path] = at;
  }
  return { ...session, readAt, pinned: [...palette.pinned] };
}

async function historyPath(shell: HistoryIo): Promise<string> {
  const { data } = await shell.configPaths();
  return `${data.replace(/\/$/, '')}/history.json`;
}

export async function loadPaletteHistory(shell: HistoryIo, fallbackRoot: string): Promise<void> {
  historyIo = shell;
  const filePath = await historyPath(shell);
  let bytes: Uint8Array;
  try {
    bytes = await shell.readFile(filePath);
  } catch (e) {
    // Only a missing file starts empty: one that is there and could not be read is the reader's still.
    historyReadOnly = !isNotFound(e);
    historyRead = true;
    // No file to merge into, but the launch's own open may already be tracked: the palette is told of it.
    if (sessionMirror) setPaletteHydration(sessionMirror);
    return;
  }
  const loaded = parseHistoryFile(bytes);
  if (loaded.quarantine) {
    // The copy is made before anything may be written: until it is, nothing writes over the damaged file.
    const fresh = emptyHistoryEnvelope();
    const kept = await setAsideAndRestart(shell, filePath, bytes, serializeHistoryFile(fresh), 'history.json');
    historyReadOnly = !kept;
    historyRead = true;
    if (!kept) {
      if (sessionMirror) setPaletteHydration(sessionMirror);
      return;
    }
    setPaletteHydration(sessionFromHistory(fresh, fallbackRoot));
    return;
  }
  historyRead = true;
  historyReadOnly = loaded.envelope.version > HISTORY_FILE_VERSION;
  if (historyReadOnly) {
    if (sessionMirror) setPaletteHydration(sessionMirror);
    return;
  }
  // The launch's own open may be tracked before the file is read: it goes on top, not under.
  const disk = sessionFromHistory(loaded.envelope, fallbackRoot);
  const session = sessionMirror ? adoptHistory(disk, sessionMirror) : disk;
  sessionMirror = session;
  setPaletteHydration(session);
}

export async function savePaletteHistory(shell: HistoryIo, session: PaletteSession): Promise<void> {
  if (!historyRead || historyReadOnly) return;
  const filePath = await historyPath(shell);
  await writeStateFile(shell, filePath, serializeHistoryFile(historyFromSession(session)), 'history.json');
}

export async function flushPaletteHistoryFromApp(
  shell: HistoryIo,
  paletteSession: PaletteSession | undefined,
): Promise<void> {
  // The quit flush is the last word: a debounced write must not land after it.
  cancelScheduledWrite();
  // A write already on its way finishes first, so an older snapshot cannot land after this one.
  if (inFlight !== null) await inFlight;
  let palette = paletteSession ?? emptySessionUncached('/');
  for (const path of pendingPinPaths) palette = togglePin(palette, path);
  pendingPinPaths.length = 0;
  let session = sessionMirror ?? palette;
  if (sessionMirror && paletteSession !== undefined) session = mergeSessions(sessionMirror, palette);
  else if (!sessionMirror) session = palette;
  await savePaletteHistory(shell, session);
}

export {
  emptySession,
  rememberRoot,
  recordOpen,
  togglePin,
  goBack,
  goForward,
  emptyQueryPaths,
  OPENS_CAP,
  type PaletteSession,
} from './session.ts';
