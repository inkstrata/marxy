// In-memory Shell for the app harness: a recorded filesystem keyed by POSIX path.
import { imageSizeFromBytes, isInsideImageRoot } from '@marxy/core/src/render/images.ts';
import { isDeniedName } from '@marxy/core/src/index-model/deny.ts';
import { basename, dirname, extensionOf, fileKey, isWindowsPath, normalizePath, spelledAsAsked } from '@marxy/core/src/index-model/paths.ts';
import { searchContent, searchablePaths } from '@marxy/core/src/index-model/content-search.ts';
import type { ContentSignals } from '@marxy/core/src/kind/registry.ts';
import { imageFactsFromBytes, imageFormatOf } from '@marxy/core/src/viewer/image-facts.ts';
import { looksLikeMessage } from '@marxy/core/src/mail/sniff.ts';
import { startsAsRtf } from '@marxy/core';
import { magicOf, textTest } from '@marxy/core/src/viewer/bytes.ts';
import { decodedFrame, parseDecodedFrame, type DecodedText, type EncodingReadings } from '@marxy/core/src/encoding/byte-map.ts';
import { decodeBytes, encodeTextBytes, headEncoding, readingsOf } from '@marxy/core/src/encoding/decode.ts';
import { listArchiveBytes, readArchiveEntryBytes, readArchiveHeadsBytes } from '@marxy/core/src/viewer/archive-read.ts';
import type { ArchiveEntryRef, BrowseEntry, BrowseListing, ClipboardRep, Computer, DbRowsPage, FileOrigin, FileStat, ImageFacts, LockdownState, SheetPage, Shell, ShellCan, ShellNeed, TablesSummary, WatchEvent } from '@marxy/shell-api';
import { lock, type Held } from '../lockdown.ts';
import type { FontFacts, GlyphFacts } from '@marxy/core/src/viewer/font.ts';
import type { Envelope, MediaFacts } from '@marxy/core/src/viewer/media.ts';
import { standInEnvelope, standInFontFacts, standInGlyph, standInMail, standInMediaFacts, standInOffice } from '../harness/native-stand-in.ts';
import type { OutlookMail } from '@marxy/core/src/mail/outlook.ts';
import type { LegacyOffice } from '@marxy/core/src/office/legacy.ts';
import { archiveCall, boundedInflate, PAGE_ARCHIVE_LIMITS } from '../viewers/archive-bytes.ts';
import { clipboard } from './clipboard.ts';
import type { CommandRun, Playable, RunningPage } from '../app-types.ts';
import type { HistoryLog } from '../versions/history.ts';

const { BUNDLE_ID, CONCEALED, READABLE, SOURCE, TRANSIENT, checkWrite, shellError } = clipboard;

/** A fixed, realistic file time (2023-11) for every memory-shell file: a stub of 1 read as 1970 and aged "56y". */
const MEMORY_MTIME_MS = 1_700_000_000_000;

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a === b || (a.length === b.length && a.every((v, i) => v === b[i]));

export type Call = {
  readonly method: string;
  readonly args: readonly unknown[];
};

/** 1×1 PNG so fetchRemoteImage has bytes without touching the network. */
const DATA_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';

export type MemoryShell = Pick<
  Shell,
  | 'can'
  | 'lockdown'
  | 'lockDown'
  | 'readFile'
  | 'readHead'
  | 'readTail'
  | 'readRange'
  | 'imageFacts'
  | 'listArchive'
  | 'readArchiveEntry'
  | 'readArchiveHeads'
  | 'tablesOpen'
  | 'tablesRows'
  | 'tablesBlob'
  | 'stat'
  | 'fileOrigin'
  | 'writeFileAtomic'
  | 'writeFileNew'
  | 'watch'
  | 'platform'
  | 'startupMarks'
  | 'readDir'
  | 'realPath'
  | 'setTitle'
  | 'setFullscreen'
  | 'isFullscreen'
  | 'saveDialog'
  | 'onCloseRequested'
  | 'confirmClose'
  | 'searchContent'
  | 'clipboardTypes'
  | 'clipboardRead'
  | 'clipboardWriteItem'
> & {
  args(): Promise<string[]>;
  mark(name: string, t: number, data?: string): Promise<void>;
  quit(code?: number): Promise<void>;
  readonly calls: Call[];
  /** Change what this shell says it can do, and so what it refuses, while the app runs (harness). */
  allow(change: Partial<ShellCan>): void;
  emit(events: WatchEvent[]): void;
  /** Delete `path` from the store, as another program would (harness; recorded, emits nothing). */
  remove(path: string): void;
  /** Make `from` a symlink to the folder `to` for `realPath` (harness; the store itself holds no links). */
  link(from: string, to: string): void;
  queueSaveDialog(path: string | null): void;
  /**
   * Next writeFileAtomic (or writeFileNew) rejects with this shell error code (harness). With `path`, the next write to
   * that file: Marxy's own state files are written on their own schedule and must not take a refusal meant for a save.
   */
  rejectNextWrite(code: 'permission' | 'io', path?: string): void;
  /**
   * Put `bytes` at `path` as another program would (harness): unrecorded, emits nothing, no checks. With `beforeWriteNew` it is a
   * creator that wins the name between a caller's look and its write.
   */
  plant(path: string, bytes: Uint8Array): void;
  /** Put a symbolic link at the file name `path` leading to `target`, which need not exist (harness; unrecorded). */
  symlink(path: string, target: string): void;
  /** Mark `path` hidden as the system marks a name (Windows' hidden attribute, macOS's hidden flag) for `browseDir` (harness). */
  hide(path: string): void;
  /**
   * Make `path` one the system will not describe or open (harness): `browseDir` of its folder lists it as no access,
   * and `browseDir` or `readRest` of it rejects `permission`, as a folder of another account does.
   */
  deny(path: string): void;
  /**
   * Keep the file at `path` online, as a cloud placeholder is (harness): `browseDir` flags it `onlineOnly` and `readRest`
   * of it rejects `online-only`; `readFile`, the ordinary open, still reads it.
   */
  keepOnline(path: string): void;
  /** Say where the system recorded the file at `path` as coming from, as `fileOrigin` answers (harness); `null` takes it back. */
  setOrigin(path: string, origin: FileOrigin | null): void;
  /** Give the file at `path` the modified time `mtimeMs` in `browseDir` (harness); 0 is a date the system did not give. */
  touch(path: string, mtimeMs: number): void;
  /** Make every `setTitle` answer after `ms` (harness): the window title is set on the real shell by a call that takes time. */
  delayTitle(ms: number): void;
  /** As the desktop shell's `mark_browsed`; unrecorded, as `markOpened` is. Only a `scoped` shell keeps it. */
  markBrowsed(dir: string): Promise<string>;
  /** As the desktop shell's `browse_dir`. */
  browseDir(dir: string): Promise<BrowseListing>;
  /** As `browse_dir` given a stamp: here the stamp is the folder's names, so it moves when one is made, renamed or removed. */
  browseAgain(dir: string, known: string): Promise<BrowseListing | null>;
  /** As the desktop shell's `computer`: the one made-up computer the harness set, or a small default. */
  computer(): Promise<Computer>;
  /** Make `computer()` answer as this computer does (harness): the made-up ones are in `test/support/computers.mjs`. */
  setComputer(computer: Computer): void;
  /** As the desktop shell's `read_rest`: at most 2 MB from the start of a file. */
  readRest(path: string, max: number): Promise<Uint8Array>;
  /** Runs at the start of every `writeFileNew`, before it looks at the name (harness): the place for a racing creator to `plant`. */
  beforeWriteNew(hook: ((path: string) => void) | null): void;
  lastTitle: string | null;
  /** Whether the window is full screen (harness): what `setFullscreen` last said, or what `leaveFullscreen` set as the OS would. */
  fullscreen: boolean;
  /** The OS takes the window out of full screen without being asked (harness; the page is told on its next look). */
  leaveFullscreen(): void;
  /** Fires every listener installed through onCloseRequested (harness). */
  emitCloseRequested(): void;
  saveDialog(opts?: { defaultPath?: string }): Promise<string | null>;
  clipboardWrite(data: { readonly text: string; readonly html?: string }): Promise<void>;
  /**
   * The fake pasteboard (harness): the items on it, first item first, as `{ type: bytes }` maps.
   * Set it as another app's copy would; `clipboardWriteItem` replaces it with the one item written.
   */
  setPasteboard(items: readonly Record<string, Uint8Array>[]): void;
  /** What `clipboardWriteItem` last put on the pasteboard, markers included; null before any write. */
  readonly lastPasteboardWrite: Readonly<Record<string, Uint8Array>> | null;
  /** The types `clipboardRead` has taken bytes of, in order: the data reads, as the native side counts them. */
  readonly pasteboardDataReads: readonly string[];
  /** How many times the native write ran (one per `clipboardWriteItem` that was not refused first). */
  readonly pasteboardNativeWrites: number;
  revealInExternalEditor(path: string, line?: number): Promise<void>;
  openExternal(url: string): Promise<void>;
  /** Shows nothing: a picker the reader cancelled (harness). */
  openDialog(opts: { readonly directory?: boolean; readonly multiple?: boolean }): Promise<readonly string[]>;
  /** Hands the file to nobody, and records that it was asked (harness). */
  openInSystem(path: string, how: 'open' | 'reveal'): Promise<void>;
  /** Starts nothing: where the record lets programs run, one that prints what it was given (harness). */
  runCommand(id: string, input: Uint8Array, cwd: string | null): Promise<CommandRun>;
  fetchRemoteImage(url: string): Promise<string>;
  runPage(path: string, text: Uint8Array): Promise<RunningPage>;
  sealsPages(): Promise<boolean>;
  configPaths(): Promise<{ config: string; data: string }>;
  /**
   * Whether `path` is already in the store. Unrecorded: a missing positions.json or history.json
   * must not appear as a `readFile` on first launch (the app-harness call record is fixed).
   */
  hasFile(path: string): boolean;
  /** The bytes at `path` as another program finds them (harness): no scope, no link followed, unrecorded; null for none. */
  bytesAt(path: string): Uint8Array | null;
  /** The names directly in `dir` as another program finds them (harness): files, folders and links, unrecorded. */
  namesIn(dir: string): string[];
  /**
   * The file's bytes without arming the stale-write guard, as Tauri's `peekFile`. Recorded as `readFile`: the app-harness
   * call record (a live reload's read, an index read) is fixed.
   */
  peekFile(path: string): Promise<Uint8Array>;
  /** As the desktop shell's: `bytes` are what the app now holds for `path`, and what a save there is held to. Unrecorded. */
  recordRead(path: string, bytes: Uint8Array): void;
  /** As the desktop shell's: the call it returns lets go of what was recorded, unless `path` was recorded again since. */
  forgetRead(path: string): () => void;
  /** Whether anything (a file, or a folder: a path some file lies under) is at `path`. Unrecorded, as `hasFile` is. */
  exists(path: string): Promise<boolean>;
  imageSize(path: string): Promise<{ width: number; height: number } | null>;
  allowAssetScope(dir: string): Promise<void>;
  /** As the desktop shell's `mark_opened`; unrecorded (the app-harness call record is fixed). Only a `scoped` shell keeps it. */
  markOpened(path: string, as?: 'file' | 'root' | 'indexRoot'): Promise<string | null>;
  /** As the desktop shell's `forget_root`: the folder stops being a root. Only a `scoped` shell keeps it. */
  forgetRoot(path: string): Promise<void>;
  assetUrl(path: string): string;
  /** A blob URL of the file's bytes, typed by its magic (an SVG as image/svg+xml): what an image page draws. */
  fileUrl(path: string): string;
  playable(path: string): Promise<Playable>;
  /** What each file's head says it is: the text test and a binary's format, as the Rust detection gives them. */
  detectFiles(paths: readonly string[]): Promise<(ContentSignals | null)[]>;
  /** The native readers' facts for the demo's fonts and media (harness/native-stand-in.ts); null for anything else. */
  fontFacts(path: string, inArchive?: ArchiveEntryRef): Promise<FontFacts | null>;
  fontGlyph(path: string, face: number, code: number, inArchive?: ArchiveEntryRef): Promise<GlyphFacts | null>;
  mediaFacts(path: string, inArchive?: ArchiveEntryRef): Promise<MediaFacts | null>;
  mediaEnvelope(path: string, buckets: number, inArchive?: ArchiveEntryRef): Promise<Envelope | null>;
  hasGitMarker(dir: string): boolean;
  decodeText(bytes: Uint8Array, chosen?: string | null): Promise<DecodedText>;
  encodeText(text: Uint8Array, label: string, bom: boolean): Promise<Uint8Array>;
  encodingReadings(bytes: Uint8Array): Promise<EncodingReadings>;
  /** The Rust reader's answer for the demo's Outlook messages (harness/native-stand-in.ts); refused for any other. */
  mailFromMsg(bytes: Uint8Array): Promise<OutlookMail>;
  /** The Rust reader's answer for the demo's Word 97-2003 document and deck; refused for any other. */
  officeFromOle(bytes: Uint8Array): Promise<LegacyOffice>;
  /** As the desktop shell's `history_log`: the log the harness gave the path in `options.history`, else "not in a repository". */
  historyLog(path: string): Promise<HistoryLog>;
  /** As `history_read`: the bytes the harness gave that commit, `not-here` where it said the object is not on this computer. */
  historyRead(path: string, commit: string): Promise<Uint8Array>;
};

/**
 * A file too large to hold, made in the page and never held (a 2 GB disk image): its size and each byte on request.
 * `readFile` refuses it, as the Rust shell refuses a file over 256 MB; its head and any range read.
 */
export interface SparseFile {
  readonly size: number;
  byteAt?(offset: number): number;
}

/** A folder's stamp here: its names as one number, as the real one is the time the last of them changed. */
function stampOf(entries: readonly BrowseEntry[]): string {
  let sum = 0;
  for (const e of entries) for (let i = 0; i <= e.name.length; i++) sum = (Math.imul(sum, 31) + (e.name.charCodeAt(i) || 47)) | 0;
  return `${entries.length}:${sum}`;
}

/** The format word detection gives for magic the app reads (as `infer` names it in the Rust shell). */
const FORMAT_WORDS: Readonly<Record<string, string>> = {
  PNG: 'png', JPEG: 'jpg', GIF: 'gif', WebP: 'webp', HEIC: 'heic', AVIF: 'avif', BMP: 'bmp', ICO: 'ico', TIFF: 'tif', 'JPEG XL': 'jxl', QOI: 'qoi',
  OpenEXR: 'exr', PDF: 'pdf', 'a zip archive': 'zip', gzip: 'gz', 'a 7z archive': '7z', 'a Windows program': 'exe', 'an SQLite database': 'sqlite',
  'a font': 'ttf', 'a WOFF font': 'woff', 'a WOFF2 font': 'woff2', 'a font collection': 'ttc', 'WAV audio': 'wav', 'an MP4 container': 'mp4', 'QuickTime video': 'mov',
  'MP3 audio': 'mp3', 'Matroska or WebM video': 'mkv',
};

const MIME: Readonly<Record<string, string>> = {
  png: 'image/png', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml',
};

/** A player's type for media the webview may play from a blob, by its magic (an image's is `MIME`'s). */
const MEDIA_MIME: Readonly<Record<string, string>> = {
  'WAV audio': 'audio/wav', 'an MP4 container': 'video/mp4', 'QuickTime video': 'video/quicktime', 'MP3 audio': 'audio/mpeg', 'Matroska or WebM video': 'video/webm', Ogg: 'audio/ogg', 'FLAC audio': 'audio/flac',
};

/**
 * What the browser build and the tests have: a disk in memory, with a folder of Marxy's own. The system's pickers, its other
 * programs and its menu bar are out of a page's reach; History, links and images are answered by stand-ins.
 */
const BROWSER_CAN: ShellCan = {
  files: 'disk',
  ownFolder: true,
  watch: true,
  pick: false,
  openLinks: true,
  openFiles: false,
  reveal: false,
  runPrograms: false,
  readHistory: true,
  fetchImages: true,
  drawHtml: true,
  runPages: false,
  menuBar: false,
};

function notFound(path: string): Error & { code: 'not-found'; path: string } {
  const err = new Error(`not found: ${path}`) as Error & { code: 'not-found'; path: string };
  err.code = 'not-found';
  err.path = path;
  return err;
}

/** The most the Rust shell's `read_head` returns. */
const HEAD_CAP_BYTES = 256 * 1024;

/** The most the Rust shell's `read_rest` returns, and the most entries its `browse_dir` keeps. */
const REST_CAP_BYTES = 2 * 1024 * 1024;
const BROWSE_CAP = 100_000;

/** The most one pasteboard representation the Rust shell returns. */
const PASTEBOARD_CAP = 16 * 1024 * 1024;

const platformOf = (): MemoryShell['platform'] => {
  if (typeof navigator === 'undefined') return 'linux';
  if (navigator.platform.startsWith('Mac')) return 'macos';
  if (navigator.platform.startsWith('Win')) return 'windows';
  return 'linux';
};

/** One file of `harness/tables-demo.json`: what the desktop shell's readers gave for it, read whole. */
interface TablesRead {
  readonly summary: TablesSummary;
  readonly pages: Record<string, DbRowsPage | SheetPage>;
  readonly blobs: Record<string, string>;
}
type TablesDemo = Record<string, { readonly read: TablesRead; readonly alone?: TablesRead }>;

let tablesDemo: Promise<TablesDemo> | null = null;

/**
 * The browser build has no SQLite and no calamine: the demo's databases and workbooks answer from what the desktop
 * shell's readers gave for them (`cargo test write_the_demo_tables -- --ignored` writes it), matched by the end of the
 * path and the file's size. Any other one is said to be the desktop app's to read.
 */
async function tablesFor(path: string, size: number, alone: boolean): Promise<TablesRead> {
  tablesDemo ??= import('../harness/tables-demo.json?raw').then((m) => JSON.parse(m.default) as TablesDemo);
  const demo = await tablesDemo;
  const key = Object.keys(demo).find((k) => path.endsWith(`/${k}`));
  const read = key ? (alone ? (demo[key]!.alone ?? demo[key]!.read) : demo[key]!.read) : null;
  const own = read?.summary.db?.size ?? read?.summary.book?.size;
  if (!read || own !== size) {
    throw Object.assign(new Error('This build reads only the demo’s own databases and workbooks: the desktop app reads any.'), { code: 'unsupported', path });
  }
  return read;
}

/**
 * What the Rust shell's reader says of an archive's entry: the same file, read from memory as a copy
 * with nothing beside it.
 */
function asEntry(summary: TablesSummary): TablesSummary {
  return summary.db ? { ...summary, db: { ...summary.db, state: 'copy', copyWhy: 'entry', wal: null, shm: null } } : summary;
}

const b64bytes = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** A path as the app gives one: absolute. An archive's entry held in memory (`archive-entry:4/notes`) names nothing on disk. */
function onDiskOnly(path: string): void {
  if (/^([A-Za-z]:[\\/]|\/)/.test(path)) return;
  throw refusal('invalid', `${path}: not a path on disk (every path the app reads is absolute)`, path);
}

/** Whether `path` (normalised) lies in Marxy's own folders: the data folder, and in the config folder's its `looks/` and `themes/`. */
const inOwnFolder = (path: string): boolean => ['/data', '/looks', '/themes'].some((dir) => path === dir || path.startsWith(`${dir}/`));

type Need = 'read' | 'list' | 'folder' | 'write' | 'create' | 'rest';

/**
 * What one watch hears, as the desktop's watches do (src-tauri/src/watch): a folder's own files, or with `recursive` every
 * file below it but those in the folders of tools and in the ones it was told to leave out. A rename that crosses the
 * watch's edge is a file made or a file gone, since the watch knows nothing of the other side.
 */
function watchScope(root: string, recursive: boolean, ignore: readonly string[], linked: readonly string[] = []) {
  const prefix = root === '/' ? '/' : `${root}/`;
  let left = ignore.map(normalizePath);
  const holds = (path: string): boolean => {
    const at = normalizePath(path);
    if (!at.startsWith(prefix)) return linked.includes(dirname(at));
    const folders = at.slice(prefix.length).split('/').slice(0, -1);
    if (!recursive) return folders.length === 0;
    return !folders.some(isDeniedName) && !left.some((dir) => at.startsWith(`${dir}/`));
  };
  return {
    holds,
    ignored: (): readonly string[] => left,
    ignore(next: readonly string[]): void {
      left = next.map(normalizePath);
    },
    of: (events: readonly WatchEvent[]): WatchEvent[] =>
      events.flatMap((event): WatchEvent[] => {
        if (event.to === undefined) return holds(event.path) ? [event] : [];
        const [from, to] = [holds(event.path), holds(event.to)];
        if (from && to) return [event];
        return from ? [{ kind: 'removed', path: event.path }] : to ? [{ kind: 'created', path: event.to }] : [];
      }),
  };
}

/** A refusal the desktop shell gives for `path`, with its code. */
function refusal(code: 'invalid' | 'permission' | 'online-only' | 'refused' | 'changed' | 'io', message: string, path: string): Error & { code: typeof code; path: string } {
  return Object.assign(new Error(message), { code, path });
}

function outside(path: string): Error & { code: 'outside'; path: string } {
  return Object.assign(new Error(`${path}: Marxy reads only the files you opened and the folders you chose`), { code: 'outside' as const, path });
}

/**
 * The desktop shell's scope (src-tauri/src/scope.rs) over POSIX paths: the files the reader opened, the folders they
 * chose (roots, and folders scoped for a document), and Marxy's own (`/data`; the config folder is `/`, so only the files
 * directly in it, and its `looks/` and `themes/`). `served` is what `marxy-file://` answers: an opened file, or a file in a scoped
 * folder that is no dot name and not under a dot or denied folder there. A folder the reader browsed in the explorer is
 * flat: it is listed, it and what lies directly in it give their facts, and a file directly in it is read on rest; never
 * read otherwise, never written, and never a file one folder down.
 */
function createScope(fold: (path: string) => string, assetScopes: ReadonlySet<string>, isFolder: (path: string) => boolean) {
  const files = new Set<string>();
  const places = new Set<string>();
  /** Roots something besides the index chose: letting go of the index's hold leaves them. */
  const kept = new Set<string>();
  const browsed = new Set<string>();
  const key = (path: string): string => fold(normalizePath(path).replace(/(.)\/$/, '$1'));
  const under = (path: string, dir: string): boolean => dir === '/' || path === dir || path.startsWith(`${dir}/`);
  const own = (p: string): boolean => inOwnFolder(p) || (p.lastIndexOf('/') === 0 && p !== '/' && !isFolder(p));
  // A folder scoped for a document is one the reader chose too, as `allow_asset_scope`'s folders are in Rust.
  const chosen = (): string[] => [...places, ...[...assetScopes].map(key)];
  const inside = (p: string): boolean => files.has(p) || chosen().some((d) => under(p, d)) || own(p);
  const above = (dir: string): boolean => [...files, ...chosen(), '/data'].some((held) => under(held, dir));
  const gitDir = (p: string): string | null =>
    p.endsWith('/.git') ? p.slice(0, -'/.git'.length) || '/' : p.endsWith('/.git/HEAD') ? p.slice(0, -'/.git/HEAD'.length) || '/' : null;
  const parent = (p: string): string => p.slice(0, p.lastIndexOf('/')) || '/';
  return {
    holds(path: string, need: Need): boolean {
      if (path.split(/[\\/]/).includes('..')) return false;
      const p = key(path);
      const probe = gitDir(p);
      // Writing is narrower than reading: a file opened or named, and Marxy's own folders; a root or a scoped folder is
      // read-only. A probe is not limited to the nearest repository here, as it is on the desktop.
      const writable = files.has(p) || own(p);
      switch (need) {
        case 'write':
          return writable;
        case 'create':
          return writable || [...files].some((f) => parent(f) === parent(p));
        case 'read':
          return inside(p) || (probe !== null && above(probe));
        case 'list':
          return inside(p) || above(p) || (probe !== null && above(probe)) || browsed.has(p) || (p !== '/' && browsed.has(parent(p)));
        case 'folder':
          return inside(p) || [...files].some((f) => parent(f) === p) || browsed.has(p);
        case 'rest':
          return inside(p) || (p !== '/' && browsed.has(parent(p)));
      }
    },
    browse(dir: string): void {
      browsed.add(key(dir));
    },
    served(path: string): boolean {
      const p = key(path);
      if (files.has(p)) return true;
      return [...assetScopes].some((dir) => {
        const d = key(dir);
        if (!under(p, d)) return false;
        const rest = (d === '/' ? p.slice(1) : p.slice(d.length + 1)).split('/');
        return !rest.some((name, i) => name.startsWith('.') || (i + 1 < rest.length && isDeniedName(name)));
      });
    },
    open(path: string, as: 'file' | 'root' | 'indexRoot'): void {
      (as === 'file' ? files : places).add(key(path));
      if (as === 'root') kept.add(key(path));
    },
    forget(path: string): void {
      if (!kept.has(key(path))) places.delete(key(path));
    },
  };
}

/**
 * Files Marxy writes on a schedule of its own: a file's earlier copies (`versions-<sha1>`) and what is typed and not saved
 * (`draft-NN`). The next write a test has refused is the reader's or Marxy's other state, and these do not take it.
 */
const OWN_SCHEDULE = /\/(?:versions-[0-9a-f]{40}(?:\.json|-\d\d)|draft-\d\d)$/;

/**
 * An in-memory filesystem the Playwright harness drives. Paths are POSIX absolute; a missing
 * `readFile` rejects with `code: 'not-found'`.
 */
export function createMemoryShell(
  files: Record<string, Uint8Array>,
  options: {
    readonly caseInsensitive?: boolean;
    readonly sparse?: Readonly<Record<string, SparseFile>>;
    /**
     * Answer only as the desktop shell's scope does (src-tauri/src/scope.rs): a path command refuses (`outside`) a path
     * that is no file the reader opened (`markOpened`, a Save as name), no folder they chose (`markOpened` as a root,
     * `allowAssetScope`) and none of Marxy's own (`/data`, the config folder's own files, `looks/` and `themes/`), and
     * `readRange` and the viewers' calls serve only an opened file or one in a scoped folder. The app's browser build and
     * its harness turn it on, so a flow that reads before it tells the shell fails in the browser tests too.
     */
    readonly scoped?: boolean;
    /**
     * What this shell can do, where it is not what the browser build can (`BROWSER_CAN`): a shell without a folder of
     * Marxy's own, or one held to the file it shows. What it cannot, its calls refuse (`unsupported`).
     */
    readonly can?: Partial<ShellCan>;
    /** Whether the engine leaves a page that runs no way out: yes unless said. */
    readonly sealsPages?: boolean;
    /** Lockdown is on from the start, as config.toml has it on or cannot be read (harness): the shell itself reads no config. */
    readonly lockdown?: LockdownState['why'];
    /** What History answers (harness), by path: its log, and each commit's bytes or `'not-here'`. A path not named is in no repository. */
    readonly history?: Readonly<Record<string, { readonly log: HistoryLog; readonly versions?: Readonly<Record<string, Uint8Array | 'not-here'>> }>>;
  } = {},
): MemoryShell {
  const store = new Map<string, Uint8Array>();
  /** Every folder a file has lain in: one emptied since is still there to write in, and one never made is not. */
  const folders = new Set<string>(['/', '/data', '/config']);
  const madeFolder = (path: string): void => {
    for (let dir = path; !folders.has(dir); dir = dirname(dir)) folders.add(dir);
  };
  const put = (path: string, bytes: Uint8Array): void => {
    store.set(path, bytes);
    madeFolder(dirname(path));
  };
  for (const [path, bytes] of Object.entries(files)) put(path, bytes.slice());
  const sparse = new Map<string, SparseFile>(Object.entries(options.sparse ?? {}));
  // Listed like any file (an empty placeholder in the store), its size and bytes from `sparse`.
  for (const path of sparse.keys()) put(path, new Uint8Array());
  const sizeOf = (path: string, bytes: Uint8Array | undefined): number => sparse.get(path)?.size ?? bytes?.byteLength ?? 0;
  const rangeOf = (path: string, offset: number, length: number): Uint8Array => {
    const big = sparse.get(path);
    if (big) {
      const end = Math.min(big.size, offset + length);
      const out = new Uint8Array(Math.max(0, end - offset));
      for (let i = 0; i < out.length; i++) out[i] = big.byteAt?.(offset + i) ?? 0;
      return out;
    }
    const bytes = store.get(path);
    if (!bytes) throw notFound(path);
    return bytes.slice(offset, offset + length);
  };
  const can: Held<ShellCan> = { ...BROWSER_CAN, ...options.can };
  const lockdown: Held<LockdownState> = { why: null };
  if (options.lockdown) lock(can, lockdown, options.lockdown);
  /** Refuses what the record says this shell cannot do. */
  const needs = (need: ShellNeed, what: string): void => {
    if (!can[need]) throw Object.assign(new Error(`${what} is not something this shell can do`), { code: 'unsupported' as const });
  };
  const needsDisk = (): void => {
    if (can.files !== 'disk') throw Object.assign(new Error('this shell has only the files it was given'), { code: 'unsupported' as const });
  };
  const calls: Call[] = [];
  const record = (method: string, args: readonly unknown[] = []) => { calls.push({ method, args }); };
  /**
   * The bytes a reader reads: the file's, or entry `inArchive` of the archive at `path`, read by the twin
   * under the Rust shell's rules and sentences. `key` names it for the demo's tables: the archive's path, then the entry's.
   */
  const readerBytes = async (path: string, inArchive: ArchiveEntryRef | undefined): Promise<{ bytes: Uint8Array; key: string }> => {
    if (scope && !scope.served(path)) throw outside(path);
    const bytes = store.get(path);
    if (!bytes) throw notFound(path);
    if (!inArchive) return { bytes, key: path };
    const entry = await archiveCall(path, () => readArchiveEntryBytes(bytes, basename(path), inArchive.index, inArchive.name, boundedInflate, PAGE_ARCHIVE_LIMITS));
    return { bytes: entry, key: `${path}!/${inArchive.name}` };
  };
  const watches = new Set<(events: readonly WatchEvent[]) => void>();
  /** What `readFile` last gave for a file, or was last saved or adopted there: what a save that does not say what it expects is held to. */
  const lastRead = new Map<string, { readonly bytes: Uint8Array }>();
  const closeListeners: Array<() => void> = [];
  const links = new Map<string, string>();
  /** Symbolic links at file names: the name is taken whether or not the target exists. */
  const fileLinks = new Map<string, string>();
  /** Names the system marks hidden, and paths it will not describe (`hide`, `deny`). */
  let computerNow: Computer = { home: '/home/me', volumes: [{ path: '/', label: 'System', kind: 'local', total: 512_000_000_000, free: 128_000_000_000 }] };
  const hiddenPaths = new Set<string>();
  const denied = new Set<string>();
  const keptOnline = new Set<string>();
  const touched = new Map<string, number>();
  const origins = new Map<string, FileOrigin>();
  const onlineKey = (path: string): string => fold(normalizePath(path).replace(/(.)\/$/, '$1'));
  let beforeNew: ((path: string) => void) | null = null;
  // APFS by default is case-insensitive and case-preserving, and so is a Windows drive: `Notes.md` and `notes.md` are one name.
  const fold = (path: string): string => (options.caseInsensitive || /^[A-Za-z]:[\\/]/.test(path) ? path.toLowerCase() : path);
  /** What is at `path` in the way a create-only write sees it: nothing is followed, so a link is a link. */
  const occupant = (path: string): 'file' | 'folder' | 'link' | null => {
    const want = fold(path.replace(/\/$/, ''));
    for (const key of fileLinks.keys()) if (fold(key) === want) return 'link';
    for (const key of store.keys()) if (fold(key) === want) return 'file';
    for (const key of store.keys()) if (fold(key).startsWith(`${want}/`)) return 'folder';
    return null;
  };
  /** The file at `path` as this shell spells it: its own name, else, where case is no difference (a drive, or `caseInsensitive`), the one kept. */
  const storedAs = (path: string): string | null => {
    const at = normalizePath(path);
    const own = followed(at);
    if (store.has(own)) return own;
    const want = fold(at);
    if (want === at && !options.caseInsensitive && !isWindowsPath(at)) return null;
    for (const key of store.keys()) if (fold(key) === want) return key;
    return null;
  };
  /** Where the file at `path` is: a link's target, as a read or a save of it reaches. */
  const followed = (path: string): string => {
    let at = path;
    for (let hops = 0; hops < 40 && fileLinks.has(at); hops++) at = fileLinks.get(at)!;
    return at;
  };
  /** `path` with its folder links followed, segment by segment as the OS does: a link is replaced by its target before a later `..` pops it. */
  const throughLinks = (path: string): string => {
    let out: string[] = [];
    let todo = path.split('/').filter((s) => s !== '' && s !== '.');
    for (let hops = 0; todo.length > 0; ) {
      // scale: the segments of one path, shifted off a short list
      const seg = todo.shift()!;
      if (seg === '..') { out.pop(); continue; }
      out.push(seg);
      const target = links.get(`/${out.join('/')}`);
      if (target !== undefined && ++hops < 40) {
        out = [];
        todo = [...target.split('/').filter((s) => s !== '' && s !== '.'), ...todo];
      }
    }
    return `/${out.join('/')}`;
  };
  /** The stored bytes of the document at `path`, refused as the desktop refuses a folder and a file that is not there. */
  const documentAt = (path: string): Uint8Array => {
    onDiskOnly(path);
    guard(path, 'read');
    const at = followed(path);
    if (at !== path) guard(at, 'read');
    const bytes = store.get(at);
    if (bytes) return bytes;
    if (occupant(at) === 'folder') throw refusal('refused', `${path}: not a regular file (a folder, pipe or device cannot be opened)`, path);
    throw notFound(path);
  };
  /** A write's folder must be there; one missing in Marxy's own folders is made, by the write that needs it. */
  const intoFolder = (path: string): void => {
    const dir = dirname(normalizePath(path));
    if (!folders.has(dir) && !/^[A-Za-z]:$/.test(dir) && !inOwnFolder(dir)) throw notFound(path);
  };
  let queuedSave: string | null | undefined;
  let writeReject: { code: 'permission' | 'io'; path?: string } | null = null;
  const assetScopes = new Set<string>();
  // The fake pasteboard. Nothing below touches it except the three clipboard methods.
  let pasteboard: Record<string, Uint8Array>[] = [];
  const dataReads: string[] = [];
  let nativeWrites = 0;
  let lastWrite: Record<string, Uint8Array> | null = null;
  const isConcealed = () => pasteboard.some((item) => CONCEALED in item);

  const scope = options.scoped ? createScope(fold, assetScopes, (path) => occupant(path) === 'folder') : null;
  /** Throws `outside` when the scope does not hold `path` for `need`; a shell that is not `scoped` holds everything. */
  const guard = (path: string, need: Need): void => {
    if (scope && !scope.holds(path, need)) throw outside(path);
  };
  /** Refuses a path whose head and end the app's own shell would not read: out of reach, gone, a folder or a link. */
  const regularFile = (path: string): void => {
    onDiskOnly(path);
    guard(path, 'read');
    if (!store.has(path)) {
      if (occupant(path) !== null) throw refusal('invalid', `${path}: not a regular file`, path);
      throw notFound(path);
    }
  };

  const assertAssetScope = (path: string): void => {
    for (const dir of assetScopes) {
      if (isInsideImageRoot(path, dir)) return;
    }
    const err = new Error(`asset scope does not include ${path}`) as Error & { code: 'permission'; path: string };
    err.code = 'permission';
    err.path = path;
    throw err;
  };

  let titleDelay = 0;

  const canonicalFolder = async (dir: string): Promise<string> => {
    // A Windows-style path (a drive) is judged as Windows judges it: its case is not a difference, and a part's trailing
    // dots and spaces are dropped. Anywhere else a name is exact, unless this shell stands for a case-insensitive volume.
    const windowsStyle = /^[A-Za-z]:[\\/]/.test(dir);
    if (!dir.startsWith('/') && !windowsStyle) throw refusal('invalid', `${dir}: not a path on disk (every path the app reads is absolute)`, dir);
    let at = normalizePath(dir).replace(/(.)\/$/, '$1');
    if (windowsStyle) at = at.replace(/^[a-z]:/, (d) => d.toUpperCase()).split('/').map((part, i) => (i === 0 ? part : part.replace(/[. ]+$/, ''))).join('/').replace(/\/{2,}/g, '/');
    if (at.split('/').includes('..')) throw outside(dir);
    if (store.has(at)) throw refusal('invalid', `${dir}: not a folder`, dir);
    const folded = (x: string): string => (windowsStyle || options.caseInsensitive ? x.toLowerCase() : x);
    let found = false;
    if (windowsStyle || options.caseInsensitive) {
      // The answer is the name as it is kept: the first stored spelling of every part.
      const depth = at.split('/').length;
      const want = folded(at);
      for (const key of [...store.keys(), ...fileLinks.keys()]) {
        const head = key.split('/').slice(0, depth).join('/');
        if (folded(head) !== want) continue;
        if (head === key) throw refusal('invalid', `${dir}: not a folder`, dir);
        at = head;
        found = true;
        break;
      }
    }
    const isRoot = at === '/' || /^[A-Za-z]:$/.test(at);
    if (!found && !isRoot && !(await shell.exists(at))) throw notFound(dir);
    return at;
  };

  /** The listing `browseDir` and `browseAgain` give, unrecorded. */
  const browse = async (dir: string): Promise<BrowseListing> => {
    guard(dir, 'folder');
    const root = normalizePath(dir).replace(/(.)\/$/, '$1');
    if (denied.has(root)) throw refusal('permission', `${dir}: no access`, dir);
    if (store.has(root)) throw refusal('invalid', `${dir}: not a folder`, dir);
    if (root !== '/' && !(await shell.exists(root))) throw notFound(dir);
    const prefix = root === '/' ? '/' : `${root}/`;
    const kids = new Map<string, BrowseEntry>();
    const add = (name: string, isDir: boolean, size: number): void => {
      const path = `${prefix}${name}`;
      const dot = name.startsWith('.');
      if (denied.has(path)) {
        kids.set(name, { path, name, isDir: false, size: 0, mtimeMs: 0, ...(dot ? { hidden: true } : {}), noAccess: true });
        return;
      }
      const hidden = dot || hiddenPaths.has(path);
      const leftOut = !isDir ? undefined : isDeniedName(name) ? 'denied' as const : dot ? 'dot' as const : undefined;
      const onlineOnly = !isDir && keptOnline.has(onlineKey(path));
      kids.set(name, { path, name, isDir, size, mtimeMs: touched.get(path) ?? MEMORY_MTIME_MS, ...(hidden ? { hidden } : {}), ...(leftOut ? { leftOut } : {}), ...(onlineOnly ? { onlineOnly } : {}) });
    };
    for (const path of store.keys()) {
      if (!path.startsWith(prefix) || path === root) continue;
      const rest = path.slice(prefix.length);
      const slash = rest.indexOf('/');
      const name = slash === -1 ? rest : rest.slice(0, slash);
      if (!name) continue;
      if (slash !== -1) { if (!kids.get(name)?.isDir && !kids.get(name)?.noAccess) add(name, true, 0); continue; }
      if (!kids.has(name)) add(name, false, sizeOf(path, store.get(path)));
    }
    // Links, as the desktop lists them: flagged, with where they lead and what is there.
    const leads = (target: string): 'file' | 'folder' | 'nowhere' => (store.has(target) ? 'file' : [...store.keys()].some((k) => k.startsWith(`${target}/`)) ? 'folder' : 'nowhere');
    for (const [from, to] of [...links, ...fileLinks]) {
      if (from.slice(0, from.lastIndexOf('/')) !== (root === '/' ? '' : root)) continue;
      const name = from.slice(from.lastIndexOf('/') + 1);
      const at = leads(to);
      const size = at === 'file' ? sizeOf(to, store.get(to)) : 0;
      const hidden = name.startsWith('.') || hiddenPaths.has(from);
      const onlineOnly = at === 'file' && keptOnline.has(onlineKey(to));
      kids.set(name, { path: from, name, isDir: at === 'folder', size, mtimeMs: MEMORY_MTIME_MS, ...(hidden ? { hidden } : {}), ...(onlineOnly ? { onlineOnly } : {}), link: { to, leads: at } });
    }
    const all = [...kids.values()];
    const entries = all.slice(0, BROWSE_CAP).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    const network = computerNow.volumes.some((v) => v.kind === 'network' && (root === v.path || root.startsWith(`${v.path}/`)));
    return { entries, total: all.length, stamp: stampOf(all), ...(network ? { network } : {}) };
  };
  const shell: MemoryShell = {
    calls,
    can,
    lockdown,
    async lockDown() {
      record('lockDown');
      lock(can, lockdown, 'set');
    },
    allow(change) {
      Object.assign(can, change);
    },
    lastTitle: null,
    fullscreen: false,
    platform: platformOf(),
    async args() {
      record('args');
      return [];
    },
    async mark(name, t, data) {
      record('mark', [name, t, data]);
    },
    async quit(code) {
      record('quit', [code]);
    },
    async startupMarks() {
      record('startupMarks');
      return {};
    },
    async readFile(path) {
      record('readFile', [path]);
      const bytes = documentAt(path);
      if (sparse.has(followed(path))) {
        const err = new Error(`${path}: too large to open (over 256 MB)`) as Error & { code: 'refused'; path: string };
        err.code = 'refused';
        err.path = path;
        throw err;
      }
      lastRead.set(fileKey(path), { bytes });
      return bytes.slice();
    },
    async readHead(path, maxBytes) {
      record('readHead', [path, maxBytes]);
      regularFile(path);
      return rangeOf(path, 0, Math.min(maxBytes, HEAD_CAP_BYTES));
    },
    async readTail(path, maxBytes) {
      record('readTail', [path, maxBytes]);
      regularFile(path);
      if (keptOnline.has(onlineKey(path))) throw refusal('online-only', `${path}: kept online, not read until it is opened`, path);
      const size = sizeOf(path, store.get(path));
      const take = Math.max(0, Math.min(maxBytes, HEAD_CAP_BYTES, size));
      return rangeOf(path, size - take, take);
    },
    async readRange(path, offset, length) {
      record('readRange', [path, offset, length]);
      // Through `marxy-file://` on the desktop, which answers 403 for a file it does not serve.
      if (scope && !scope.served(path)) throw Object.assign(new Error(`${path}: could not be read (403)`), { code: 'refused', path });
      if (!store.has(path)) throw notFound(path);
      return rangeOf(path, Math.max(0, offset), Math.max(0, Math.min(length, 4 * 1024 * 1024)));
    },
    async imageFacts(path): Promise<ImageFacts | null> {
      if (!store.has(path) || sparse.has(path) || (scope && !scope.served(path))) return null;
      const inflate = (packed: Uint8Array, limit?: number): Promise<Uint8Array> => boundedInflate(packed, 'deflate', limit);
      // Past the cap by one byte at most, so a bomb is never unpacked whole.
      const gunzip = (packed: Uint8Array, cap: number): Promise<Uint8Array | null> => boundedInflate(packed, 'gzip', cap + 1).catch(() => null);
      // A browser draws no HEIC, so on Windows the memory shell answers as a Windows without the codec does.
      return imageFactsFromBytes(store.get(path)!, { inflate, gunzip, extension: extensionOf(path), system: 'this browser', windows: platformOf() === 'windows' });
    },
    async listArchive(path) {
      record('listArchive', [path]);
      if (scope && !scope.served(path)) throw outside(path);
      if (!store.has(path)) throw notFound(path);
      if (sparse.has(path)) return null;
      return archiveCall(path, () => listArchiveBytes(store.get(path)!, basename(path), boundedInflate, PAGE_ARCHIVE_LIMITS));
    },
    async readArchiveEntry(path, index, name) {
      record('readArchiveEntry', [path, index, name]);
      if (scope && !scope.served(path)) throw outside(path);
      if (!store.has(path)) throw notFound(path);
      return archiveCall(path, () => readArchiveEntryBytes(store.get(path)!, basename(path), index, name, boundedInflate, PAGE_ARCHIVE_LIMITS));
    },
    async readArchiveHeads(path, wants, maxEach) {
      record('readArchiveHeads', [path, wants, maxEach]);
      if (scope && !scope.served(path)) throw outside(path);
      if (!store.has(path)) throw notFound(path);
      return archiveCall(path, () => readArchiveHeadsBytes(store.get(path)!, basename(path), wants, maxEach, boundedInflate, PAGE_ARCHIVE_LIMITS));
    },
    async tablesOpen(path, alone, inArchive) {
      record('tablesOpen', inArchive ? [path, alone ?? false, inArchive] : [path, alone ?? false]);
      const { bytes, key } = await readerBytes(path, inArchive);
      const head = clipboard.textLoose(bytes.subarray(0, 16));
      const zipOrCfb = bytes[0] === 0x50 && bytes[1] === 0x4b ? true : bytes[0] === 0xd0 && bytes[1] === 0xcf;
      if (head !== 'SQLite format 3\0' && !zipOrCfb) return null;
      const summary = (await tablesFor(key, bytes.length, !inArchive && (alone ?? false))).summary;
      return inArchive ? asEntry(summary) : summary;
    },
    async tablesRows(path, part, from, count, alone, full, inArchive) {
      record('tablesRows', inArchive ? [path, part, from, count, inArchive] : [path, part, from, count]);
      const { bytes, key } = await readerBytes(path, inArchive);
      const page = (await tablesFor(key, bytes.length, !inArchive && (alone ?? false))).pages[part];
      if (!page) throw Object.assign(new Error(`${part} is not a part of this file`), { code: 'invalid', path });
      if ('rows' in page) {
        const n = Math.min(count, full ? 5_000 : 200);
        return { ...page, from, rows: page.rows.slice(from, from + n), rowids: page.rowids?.slice(from, from + n) ?? null };
      }
      const to = from + Math.min(count, full ? 100_000 : 2_000);
      return { from, to, cells: page.cells.filter(([r]) => r >= from && r < to), merges: page.merges.filter((m) => m[2] >= from && m[0] < to) };
    },
    async tablesBlob(path, part, _rowid, row, column, max, alone, inArchive) {
      record('tablesBlob', inArchive ? [path, part, row, column, max, inArchive] : [path, part, row, column, max]);
      const { bytes, key } = await readerBytes(path, inArchive);
      const blob = (await tablesFor(key, bytes.length, !inArchive && (alone ?? false))).blobs[`${part}\u0000${row}\u0000${column}`];
      if (blob === undefined) throw Object.assign(new Error('This build holds only the demo’s small BLOBs.'), { code: 'unsupported', path });
      return b64bytes(blob).slice(0, Math.min(max, 16 * 1024 * 1024));
    },
    async fontFacts(path, inArchive) {
      if (inArchive) {
        record('fontFacts', [path, inArchive]);
        return standInFontFacts((await readerBytes(path, inArchive)).bytes);
      }
      return store.has(path) && !sparse.has(path) ? standInFontFacts(store.get(path)!) : null;
    },
    async fontGlyph(path, face, code, inArchive) {
      if (inArchive) {
        record('fontGlyph', [path, inArchive]);
        return standInGlyph((await readerBytes(path, inArchive)).bytes, face, code);
      }
      return store.has(path) && !sparse.has(path) ? standInGlyph(store.get(path)!, face, code) : null;
    },
    async mediaFacts(path, inArchive) {
      if (inArchive) {
        record('mediaFacts', [path, inArchive]);
        return standInMediaFacts((await readerBytes(path, inArchive)).bytes);
      }
      return store.has(path) && !sparse.has(path) ? standInMediaFacts(store.get(path)!) : null;
    },
    async mediaEnvelope(path, _buckets, inArchive) {
      if (inArchive) {
        record('mediaEnvelope', [path, inArchive]);
        return standInEnvelope((await readerBytes(path, inArchive)).bytes);
      }
      return store.has(path) && !sparse.has(path) ? standInEnvelope(store.get(path)!) : null;
    },
    async detectFiles(paths) {
      return paths.map((path) => {
        if (!store.has(path) || (scope && !scope.holds(path, 'read'))) return null;
        const head = rangeOf(path, 0, 8192);
        if (head.length === 0) return { class: 'empty' } as const;
        const magic = magicOf(head);
        const t = textTest(head);
        // As detect.rs decides: a UTF-16 or UTF-32 BOM is text; magic it knows, or a NUL in the head, is binary; the rest is
        // text, said as not UTF-8 when it is not.
        const encoding = headEncoding(head, sizeOf(path, store.get(path)) > head.length);
        if (encoding?.startsWith('utf-16') || encoding?.startsWith('utf-32')) return { class: 'text', encoding } as const;
        // As detect.rs: a PNM header under a PNM name is the picture, though P1 to P3 are text throughout.
        if (/\.(pbm|pgm|ppm|pnm|pam)$/i.test(path) && head[0] === 0x50 && head[1] >= 0x31 && head[1] <= 0x37 && [0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x20].includes(head[2])) return { class: 'binary', format: 'pnm' } as const;
        if ((magic && FORMAT_WORDS[magic.format]) || t.nul > 0) return { class: 'binary', format: startsAsRtf(head) ? 'rtf' : magic ? FORMAT_WORDS[magic.format] : undefined } as const;
        // As detect.rs: RTF is RTF whatever its name.
        if (startsAsRtf(head)) return { class: 'text', ...(encoding ? { encoding } : {}), lang: 'rtf' } as const;
        // As detect.rs's heuristic: a file with no extension whose head is a message's headers is mail.
        if (!/\.[^./]+$/.test(path.slice(path.lastIndexOf('/') + 1)) && looksLikeMessage(head)) return { class: 'text', lang: 'eml' } as const;
        return encoding === '8-bit' ? ({ class: 'text', encoding } as const) : ({ class: 'text' } as const);
      });
    },
    // The Rust encoding module's port: bytes in, text and its byte map out, as the frame Rust answers with.
    async decodeText(bytes, chosen) {
      return parseDecodedFrame(decodedFrame(decodeBytes(bytes, chosen)));
    },
    async encodeText(text, label, bom) {
      try {
        return encodeTextBytes(text, label, bom);
      } catch (e) {
        throw shellError('refused', (e as Error).message);
      }
    },
    async encodingReadings(bytes) {
      return readingsOf(bytes);
    },
    async mailFromMsg(bytes) {
      record('mailFromMsg', [bytes.length]);
      const mail = standInMail(bytes);
      if (!mail) throw shellError('unsupported', 'This build reads only the demo’s own Outlook messages: the desktop app reads any.');
      return mail;
    },
    async officeFromOle(bytes) {
      record('officeFromOle', [bytes.length]);
      const office = standInOffice(bytes);
      if (!office) throw shellError('unsupported', 'This build reads only the demo’s own Word 97-2003 document and deck: the desktop app reads any.');
      return office;
    },
    async historyLog(path) {
      record('historyLog', [path]);
      needs('readHistory', 'reading history');
      return options.history?.[path]?.log ?? { kind: 'not-repository' };
    },
    async historyRead(path, commit) {
      record('historyRead', [path, commit]);
      needs('readHistory', 'reading history');
      const got = options.history?.[path]?.versions?.[commit];
      if (got === undefined) throw shellError('not-found', 'that commit does not hold this file');
      if (got === 'not-here') throw shellError('unsupported', 'not-here');
      return got.slice();
    },
    async realPath(path) {
      record('realPath', [path]);
      onDiskOnly(path);
      if (/^[A-Za-z]:[\\/]/.test(path)) {
        // A drive path is named as Windows names it (its stored case, no trailing dot or space), a root as `C:`.
        const at = storedAs(path) ?? (await canonicalFolder(path));
        guard(/^[A-Za-z]:$/.test(at) ? `${at}/` : at, 'list');
        return at;
      }
      guard(path, 'list');
      const at = followed(throughLinks(path));
      if (!links.has(at) && !folders.has(at) && !(await shell.exists(at))) throw notFound(path);
      return at;
    },
    link(from, to) {
      links.set(from.replace(/\/$/, ''), to);
    },
    async stat(path) {
      record('stat', [path]);
      onDiskOnly(path);
      guard(path, 'list');
      const name = path.slice(path.lastIndexOf('/') + 1);
      const bytes = store.get(path);
      if (bytes) return { path, isDir: false, size: sizeOf(path, bytes), mtimeMs: MEMORY_MTIME_MS, createdMs: MEMORY_MTIME_MS };
      // Only a folder is denied by its name, as `stat_file` does.
      if (isDeniedName(name)) return null;
      const prefix = `${path.replace(/\/$/, '')}/`;
      for (const key of store.keys()) if (key.startsWith(prefix)) return { path, isDir: true, size: 0, mtimeMs: MEMORY_MTIME_MS };
      return null;
    },
    async readDir(dir) {
      record('readDir', [dir]);
      onDiskOnly(dir);
      guard(dir, 'folder');
      // A folder reached through a link is listed as the folder it leads to, its children named there.
      const named = normalizePath(dir);
      const root = (named.startsWith('/') ? throughLinks(named) : named).replace(/\/$/, '');
      if (root !== '' && !folders.has(root)) throw notFound(dir);
      const prefix = `${root}/`;
      const children = new Map<string, FileStat>();
      for (const path of store.keys()) {
        if (path === root) continue;
        if (!path.startsWith(prefix)) continue;
        const rest = path.slice(prefix.length);
        const slash = rest.indexOf('/');
        const name = slash === -1 ? rest : rest.slice(0, slash);
        if (!name || (slash !== -1 && isDeniedName(name))) continue;
        const childPath = slash === -1 ? path : `${root}/${name}`;
        const existing = children.get(name);
        const isDir = slash !== -1;
        if (existing) {
          if (isDir) children.set(name, { ...existing, isDir: true, size: 0 });
          continue;
        }
        const bytes = store.get(path);
        children.set(name, {
          path: childPath,
          isDir,
          size: isDir ? 0 : sizeOf(path, bytes),
          mtimeMs: MEMORY_MTIME_MS,
        });
      }
      return [...children.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    },
    async writeFileAtomic(path, bytes, expected) {
      record('writeFileAtomic', [path, bytes]);
      onDiskOnly(path);
      guard(path, 'write');
      if (writeReject && (writeReject.path === undefined || writeReject.path === path) && !OWN_SCHEDULE.test(path)) {
        const { code } = writeReject;
        writeReject = null;
        const err = new Error(`${path}: refused`) as Error & { code: typeof code; path: string };
        err.code = code;
        err.path = path;
        throw err;
      }
      const at = followed(path);
      if (at !== path) {
        guard(at, 'write');
        if (!store.has(at)) throw refusal('io', `${path}: is a symlink that does not resolve`, path);
      }
      intoFolder(at);
      if (occupant(at) === 'folder') throw refusal('permission', `${path}: is not a regular file; marxy saves documents only`, path);
      // The Rust write's precondition (`write_atomic_unless_changed`): the bytes the caller names, else what was last read here.
      const there = store.get(at);
      const held = expected ?? lastRead.get(fileKey(path))?.bytes;
      if (held && there && !sameBytes(there, held)) throw refusal('changed', `${path}: changed on disk since it was opened; refusing to overwrite`, path);
      const saved = bytes.slice();
      put(at, saved);
      lastRead.set(fileKey(path), { bytes: saved });
      keptOnline.delete(onlineKey(at));
    },
    async writeFileNew(path, bytes) {
      record('writeFileNew', [path, bytes]);
      onDiskOnly(path);
      guard(path, 'create');
      beforeNew?.(path);
      if (writeReject && (writeReject.path === undefined || writeReject.path === path) && !OWN_SCHEDULE.test(path)) {
        const { code } = writeReject;
        writeReject = null;
        const err = new Error(`${path}: refused`) as Error & { code: typeof code; path: string };
        err.code = code;
        err.path = path;
        throw err;
      }
      const taken = occupant(path);
      if (taken !== null) {
        const err = new Error(`${path}: there is already a ${taken === 'link' ? 'symbolic link' : taken} with this name; marxy will not replace it`) as Error & { code: 'exists'; path: string };
        err.code = 'exists';
        err.path = path;
        throw err;
      }
      intoFolder(path);
      put(path, bytes.slice());
      keptOnline.delete(onlineKey(path));
    },
    rejectNextWrite(code, path) {
      writeReject = { code, path };
    },
    plant(path, bytes) {
      put(path, bytes.slice());
      keptOnline.delete(onlineKey(path));
    },
    symlink(path, target) {
      fileLinks.set(path, target);
    },
    beforeWriteNew(hook) {
      beforeNew = hook;
    },
    async setTitle(title) {
      record('setTitle', [title]);
      if (titleDelay > 0) await new Promise<void>((r) => setTimeout(r, titleDelay));
      shell.lastTitle = title;
    },
    async setFullscreen(on) {
      record('setFullscreen', [on]);
      shell.fullscreen = on;
    },
    async isFullscreen() {
      return shell.fullscreen;
    },
    leaveFullscreen() {
      shell.fullscreen = false;
    },
    onCloseRequested(cb) {
      closeListeners.push(cb);
      return () => {
        const at = closeListeners.indexOf(cb);
        if (at >= 0) closeListeners.splice(at, 1);
      };
    },
    async confirmClose() {
      record('confirmClose');
    },
    emitCloseRequested() {
      for (const cb of closeListeners) cb();
    },
    async watch(root, onEvents, opts) {
      record('watch', opts === undefined ? [root] : [root, opts]);
      needs('watch', 'watching a folder');
      onDiskOnly(root);
      const recursive = opts?.recursive === true;
      guard(root, recursive ? 'read' : 'folder');
      const top = normalizePath(await shell.realPath(root));
      if (!folders.has(top) && !(await shell.exists(top))) throw notFound(root);
      // A folder's own watch also hears where the documents linked in it are.
      const linked = recursive ? [] : [...fileLinks].filter(([from]) => dirname(from) === top).map(([from]) => dirname(followed(from)));
      const seen = watchScope(top, recursive, opts?.ignore ?? [], linked);
      const asked = spelledAsAsked(root, top);
      const hear = (events: readonly WatchEvent[]): void => {
        const mine = seen.of(events).map((e) => (e.to === undefined ? { ...e, path: asked(e.path) } : { ...e, path: asked(e.path), to: asked(e.to) }));
        if (mine.length > 0) onEvents(mine);
      };
      watches.add(hear);
      return {
        async setIgnore(ignore) {
          record('watchIgnore', [root, ignore]);
          if (!recursive || !watches.has(hear)) return;
          const before = watchScope(top, recursive, seen.ignored());
          seen.ignore(ignore);
          const back = [...store.keys()].filter((path) => seen.holds(path) && !before.holds(path)).map((path) => ({ kind: 'created' as const, path: asked(path) }));
          if (back.length > 0) onEvents(back);
        },
        close() {
          watches.delete(hear);
        },
      };
    },
    emit(events) {
      for (const hear of [...watches]) hear(events);
    },
    remove(path) {
      record('remove', [path]);
      store.delete(path);
      keptOnline.delete(onlineKey(path));
    },
    queueSaveDialog(path) {
      queuedSave = path;
    },
    async saveDialog(opts) {
      record('saveDialog', [opts ?? {}]);
      const path = queuedSave ?? null;
      queuedSave = undefined;
      // The name the reader chose is theirs to write, as the desktop's `save_dialog` records it.
      if (path !== null) {
        scope?.open(path, 'file');
        // The system's dialog names a file in a folder that is there.
        madeFolder(dirname(path));
      }
      return path;
    },
    async clipboardWrite(data) {
      record('clipboardWrite', [data]);
    },
    setPasteboard(items) {
      pasteboard = items.map((item) => Object.fromEntries(Object.entries(item).map(([t, b]) => [t, b.slice()])));
    },
    get lastPasteboardWrite() {
      return lastWrite;
    },
    get pasteboardDataReads() {
      return dataReads;
    },
    get pasteboardNativeWrites() {
      return nativeWrites;
    },
    async clipboardTypes() {
      record('clipboardTypes');
      const types = Object.keys(pasteboard[0] ?? {});
      if (!types.includes(CONCEALED) && isConcealed()) types.push(CONCEALED);
      return types;
    },
    async clipboardRead(type) {
      record('clipboardRead', [type]);
      if (isConcealed()) throw shellError('permission', 'the clipboard holds a concealed item; Marxy does not read it');
      if (!READABLE.includes(type)) return null;
      const bytes = pasteboard[0]?.[type];
      if (!bytes) return null;
      if (bytes.byteLength > PASTEBOARD_CAP) throw shellError('invalid', `${type} is over the 16 MB clipboard cap`);
      dataReads.push(type);
      return { type, bytes: bytes.slice() };
    },
    async clipboardWriteItem(reps: readonly ClipboardRep[], meta) {
      checkWrite(reps);
      record('clipboardWriteItem', [reps, meta]);
      nativeWrites += 1;
      const item: Record<string, Uint8Array> = {};
      for (const r of reps) item[r.type] = r.bytes.slice();
      item[SOURCE] = clipboard.utf8(BUNDLE_ID);
      if (meta?.transient === true) item[TRANSIENT] = new Uint8Array();
      pasteboard = [item];
      lastWrite = item;
    },
    async openDialog(opts) {
      record('openDialog', [opts]);
      needs('pick', 'showing a picker');
      return [];
    },
    async openInSystem(path, how) {
      record('openInSystem', [path, how]);
      if (how === 'open') needs('openFiles', 'opening a file in another program');
      else needs('reveal', 'showing a file in its folder');
    },
    async runCommand(id, input, cwd) {
      record('runCommand', [id, input.length, cwd]);
      needs('runPrograms', 'starting a program');
      return { status: 0, stdout: input.slice(), stderr: '' };
    },
    async revealInExternalEditor(path, line) {
      record('revealInExternalEditor', [path, line]);
      needs('runPrograms', 'starting a program');
    },
    async openExternal(url) {
      record('openExternal', [url]);
      needs('openLinks', 'opening a link');
    },
    async fetchRemoteImage(url) {
      record('fetchRemoteImage', [url]);
      needs('fetchImages', 'fetching an image');
      return DATA_PNG;
    },
    async sealsPages() {
      return options.sealsPages ?? true;
    },
    // The page from memory, under the desktop shell's policy but for what names an address: nothing beside it is served.
    async runPage(path, text) {
      record('runPage', [path]);
      needs('runPages', 'running a page');
      if (scope && !scope.served(path)) throw outside(path);
      // After a doctype (`<!d`), or the page would be drawn by the old rules.
      const first = text.subarray(0, 256).findIndex((b) => b > 0x20);
      const doctype = first >= 0 && text[first] === 0x3c && text[first + 1] === 0x21 && (text[first + 2]! | 0x20) === 0x64;
      const from = doctype ? text.indexOf(0x3e, first) + 1 : 0;
      const policy = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'";
      const address = URL.createObjectURL(new Blob([text.slice(0, from), `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">`, text.slice(from)], { type: 'text/html' }));
      return { address, stop: () => URL.revokeObjectURL(address) };
    },
    async configPaths() {
      record('configPaths');
      needs('ownFolder', 'keeping files of its own');
      return { config: '/config', data: '/data' };
    },
    /**
     * The same search as Rust's `search_content`, over the store. Directories are path
     * prefixes and there are no symlinks, so the Rust-only symlink check has nothing to refuse here.
     */
    async searchContent(paths, query, opts) {
      record('searchContent', [paths, query, { ...opts, signal: undefined }]);
      const aborted = () => opts.signal?.aborted === true;
      const abort = () => Object.assign(new Error('content search aborted'), { name: 'AbortError' });
      if (aborted()) throw abort();
      // Only roots in scope are searched, as `search_content` keeps them.
      const roots = scope ? opts.roots.filter((r) => scope.holds(r, 'read')) : opts.roots;
      const allowed = searchablePaths(paths, roots, opts.denyGlobs ?? []);
      const result = searchContent(
        allowed,
        query,
        (path) => {
          const bytes = store.get(path);
          return bytes ? { size: bytes.byteLength, read: () => bytes.slice() } : null;
        },
        { limit: opts.limit, perFile: opts.perFile, cancelled: aborted },
      );
      if (aborted()) throw abort();
      return result;
    },
    hasFile(path) {
      return store.has(path);
    },
    bytesAt(path) {
      return store.get(path)?.slice() ?? null;
    },
    namesIn(dir) {
      const prefix = `${normalizePath(dir).replace(/\/$/, '')}/`;
      const held = [...store.keys(), ...folders, ...links.keys(), ...fileLinks.keys()];
      return [...new Set(held.filter((path) => path.startsWith(prefix) && path !== prefix).map((path) => path.slice(prefix.length).split('/')[0]!))];
    },
    async peekFile(path) {
      record('readFile', [path]);
      return documentAt(path).slice();
    },
    recordRead(path, bytes) {
      lastRead.set(fileKey(path), { bytes: bytes.slice() });
    },
    forgetRead(path) {
      const key = fileKey(path);
      const record = lastRead.get(key);
      return () => {
        if (lastRead.get(key) === record) lastRead.delete(key);
      };
    },
    async exists(path) {
      if (store.has(path)) return true;
      const prefix = `${path.replace(/\/$/, '')}/`;
      for (const key of store.keys()) if (key.startsWith(prefix)) return true;
      return false;
    },
    async imageSize(path) {
      record('imageSize', [path]);
      guard(path, 'read');
      const bytes = store.get(path);
      if (!bytes) throw notFound(path);
      const size = imageSizeFromBytes(bytes);
      // As `open_measured_image`: an image measured under a scoped folder is served, even below a dot folder there.
      if (size && scope && [...assetScopes].some((d) => isInsideImageRoot(path, d))) scope.open(path, 'file');
      return size;
    },
    async allowAssetScope(dir) {
      record('allowAssetScope', [dir]);
      assetScopes.add(normalizePath(dir));
    },
    hide(path) {
      hiddenPaths.add(normalizePath(path));
    },
    deny(path) {
      denied.add(normalizePath(path));
    },
    keepOnline(path) {
      keptOnline.add(onlineKey(path));
    },
    delayTitle(ms) {
      titleDelay = ms;
    },
    touch(path, mtimeMs) {
      touched.set(normalizePath(path), mtimeMs);
    },
    setOrigin(path, origin) {
      if (origin) origins.set(normalizePath(path), origin);
      else origins.delete(normalizePath(path));
    },
    async fileOrigin(path) {
      record('fileOrigin', [path]);
      guard(path, 'read');
      return origins.get(normalizePath(path)) ?? null;
    },
    async markBrowsed(dir) {
      needsDisk();
      const at = await canonicalFolder(dir);
      scope?.browse(/^[A-Za-z]:$/.test(at) ? `${at}/` : at);
      return at;
    },
    async browseDir(dir) {
      record('browseDir', [dir]);
      return browse(dir);
    },
    async browseAgain(dir, known) {
      record('browseAgain', [dir]);
      const listed = await browse(dir);
      return listed.stamp === known ? null : listed;
    },
    async computer() {
      record('computer', []);
      needsDisk();
      return computerNow;
    },
    setComputer(next) {
      computerNow = next;
    },
    async readRest(path, max) {
      record('readRest', [path, max]);
      if (path.split('/').includes('..')) throw outside(path);
      // A link is judged where it leads, as the desktop judges the canonical path.
      const at = fileLinks.get(path) ?? path;
      guard(path, 'rest');
      if (at !== path) guard(at, 'rest');
      if (denied.has(at)) throw refusal('permission', `${path}: no access`, path);
      if (!store.has(at)) {
        if (await shell.exists(at)) throw refusal('invalid', `${path}: not a regular file`, path);
        throw notFound(path);
      }
      if (keptOnline.has(onlineKey(at))) throw refusal('online-only', `${path}: kept online, not read until it is opened`, path);
      return rangeOf(at, 0, Math.max(0, Math.min(max, REST_CAP_BYTES)));
    },
    async markOpened(path, as) {
      if ((as === 'root' || as === 'indexRoot') && (normalizePath(path) === '/' || !(await shell.exists(path)))) throw outside(path);
      scope?.open(path, as ?? 'file');
      if (as === 'root' || as === 'indexRoot') return null;
      const real = storedAs(path);
      if (real !== null) scope?.open(real, 'file');
      return real;
    },
    async forgetRoot(path) {
      scope?.forget(path);
    },
    assetUrl(path) {
      record('assetUrl', [path]);
      assertAssetScope(path);
      const bytes = store.get(path);
      if (!bytes) throw notFound(path);
      const blob = new Blob([bytes.slice()], { type: /\.svg$/i.test(path) ? 'image/svg+xml' : 'image/png' });
      return URL.createObjectURL(blob);
    },
    fileUrl(path) {
      if (scope && !scope.served(path)) throw outside(path);
      const bytes = store.get(path);
      if (!bytes) throw notFound(path);
      const media = MEDIA_MIME[magicOf(bytes)?.format ?? ''];
      const blob = new Blob([bytes.slice()], { type: MIME[imageFormatOf(bytes) ?? ''] ?? media ?? 'application/octet-stream' });
      return URL.createObjectURL(blob);
    },
    async playable(path) {
      const url = this.fileUrl(path);
      return { url, done: () => URL.revokeObjectURL(url) };
    },
    hasGitMarker(dir) {
      const root = normalizePath(dir).replace(/\/$/, '');
      const prefix = `${root}/.git/`;
      for (const path of store.keys()) {
        if (path.startsWith(prefix) || path === `${root}/.git`) return true;
      }
      return false;
    },
  };
  return shell;
}
