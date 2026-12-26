// Export (the seventh panel): what leaves the reader. What (this file, the part the cursor is on, the files
// ticked in Places, the tray), as what (a web page, a PDF through the system's print, the file as written, plain text,
// JSON Lines for a table; one page, one Markdown file or a bundle of the ticked files; the tray as Markdown or a brief),
// then only the options of the form chosen. Saved through the system's save dialog to where the reader chooses; nothing
// here changes a file, and nothing is sent anywhere.
import { emptyFor } from '../doc-shared.ts';
import { GLANCE_CUT } from '../../kits/applies.ts';
import { isGlanceStore } from '../../document/open-glance.ts';
import { basename } from '@marxy/core/src/index-model/paths.ts';
import { isMarkdownPath } from '@marxy/core/src/kind/registry.ts';
import { delimiterFor, deriveTable } from '@marxy/core/src/data/delimited.ts';
import type { TabSet } from '@marxy/core/src/layout/frame-storage.ts';
import type { AppHandle } from '../../app-types.ts';
import { changesOf } from '../../changes/patch.ts';
import { appHandle } from '../../commands/app-handle.ts';
import { writeCopy } from '../../commands/copy-write.ts';
import { partRange } from '../../commands/cursor.ts';
import type { Command } from '../../commands/registry.ts';
import type { DocumentSnapshot, DocumentStore } from '../../document/store.ts';
import { PAPER, htmlDocument } from '../../export/build.ts';
import { bundleBase, bundleEntries, briefOf, chosenAs, defaultWhat, exportName, formsFor, isTextual, joinedMarkdown, jsonLines, leftOut, linesBytes, MANIFEST, manifestOf, notesFeed, notesMarkdown, stemOf, type BundleFile, type BundleOptions, type ExportAs, type ExportForm, type ExportWhat, type FileKind, type NotesOfFile } from '../../export/model.ts';
import { lookColours, pageHtml, pageWords, paintsWholeSheet, pageStill, printPane, withIdPrefix, type Folds } from '../../export/page.ts';
import { bytesOnDisk, fileBytesFor, pageText, strictUtf8, textOfClosedBytes, utf8InSlices, type EncodingShell } from '../../document/encoding.ts';
import { packed, surveyBundle, type Packed, type Survey } from '../../export/bundle.ts';
import { BROKEN_WORDS, brokenWords } from '../../export/bundle-links.ts';
import { readPage } from '../../export/pointed.ts';
import { fileHtml } from '../../render/export-file.ts';
import { saveExport } from '../../export/write.ts';
import { zipStore, ZipTooLarge, type ZipEntry } from '../../export/zip.ts';
import { notify } from '../../notices/index.ts';
import { foldWholeStore } from '../../commands/edits.ts';
import { hasUnsavedAt, storeAt } from '../../unsaved.ts';
import { yieldToMain } from '../../scheduler/index.ts';
import type { FilesHere } from '../../names/leads-to.ts';
import { linesOf } from '../../notes/anchor.ts';
import { allNotes, notesFor, onNotes } from '../../notes/store.ts';
import { buildAppContext } from '../../selection/bind.ts';
import { lineStarts } from '../../line/refs.ts';
import { lineSpan, partLabel } from '../../selection/cursor.ts';
import { piecesAsMarkdown } from '../../tray/markdown.ts';
import { onTray, trayPieces } from '../../tray/tray.ts';
import { onChangesSummary } from '../../changes/state.ts';
import type { PanelContext, PanelDef, PaneView, Verb } from '../types.ts';
import { btns, ck, h, hint, rd, row, sec, sg, tog } from '../ui.ts';
import { isUntitled } from '../../document/untitled.ts';
import { isAppPage, TRAY_PAGE } from '../../document/page-address.ts';

export interface ExportState {
  what: ExportWhat | null;
  readonly as: Partial<Record<ExportWhat, ExportAs>>;
  readonly opt: BundleOptions;
  look: 'worn' | 'plain';
  folds: Folds;
  notes: boolean;
  paper: 'A4' | 'Letter';
  /** What the last build made, for the reader's notice and the tests: its name, its bytes and where it went. */
  last: { readonly name: string; readonly bytes: Uint8Array; readonly text: string | null; readonly path: string | null; readonly entries: readonly string[] } | null;
  /** An export is running: its button says so and pressing it again does nothing until it is done. */
  busy?: 'save' | 'peek' | 'copy';
  /** The bundle's look at its files, under way or done, and of what; `held` by a build that waits for it, so it ends though the panel is left. */
  seen?: { readonly key: string; readonly files: FilesHere; readonly done: Promise<Survey | null>; survey: Survey | null; held: boolean; over: boolean };
  /** Whether each file that may hold secrets goes in, for the ones the reader said so of, with the ticked files they said it for. */
  secrets: { readonly of: string; readonly said: Map<string, boolean> };
  /** Set while a long page is read for a print or an export: stops it. */
  stop?: () => void;
  wired?: boolean;
  selKey?: string;
}

type Ctx = PanelContext<ExportState>;

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const kb = (n: number): string => (n < 1024 ? plural(n, 'byte', 'bytes') : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const enc = new TextEncoder();

interface Part {
  readonly start: number;
  readonly end: number;
  readonly first: number;
  readonly last: number;
  readonly short: string;
  readonly label: string;
}

interface Job {
  readonly what: ExportWhat | null;
  readonly path: string | null;
  readonly store: DocumentStore | null;
  readonly kind: FileKind | null;
  readonly part: Part | null;
  readonly ticked: readonly string[];
  readonly tray: number;
  /** The files that have notes, and those of them in the focused file's place (null when it is in none). */
  readonly noted: readonly string[];
  readonly place: { readonly name: string; readonly noted: readonly string[] } | null;
  readonly can: Readonly<Record<ExportWhat, boolean>>;
  readonly forms: readonly ExportForm[];
  readonly as: ExportAs | null;
  readonly base: string;
  readonly name: string;
}

function kindOf(ctx: Ctx, path: string): FileKind {
  const pane = ctx.pane();
  const viewer = pane?.content.viewer();
  // A viewer's page (an image, a PDF, bytes alone) is not text the page sets: only its bytes go.
  if (pane && viewer?.owns(pane.view.mode)) return { text: false, markdown: false, table: false };
  return { text: true, markdown: isMarkdownPath(path), table: delimiterFor(path) !== null };
}

/** The part the page's cursor is on in the pane in front, with its lines; null when there is none. */
function partOf(ctx: Ctx, store: DocumentStore | null): Part | null {
  const { handle } = ctx;
  const pane = ctx.pane();
  if (!store || !pane || !handle.selection.cursorReady() || handle.selection.article() !== pane.view.host.article) return null;
  const sel = handle.selection.state().selection;
  const r = partRange(sel);
  if (!r) return null;
  const span = lineSpan(store.snapshot().buffer.bytes, r.start, r.end);
  const lines = span.last > span.first ? `lines ${span.first} to ${span.last}` : `line ${span.first}`;
  const name = partLabel(sel)?.replace(/^§\s*/, '');
  return { start: r.start, end: r.end, first: span.first, last: span.last, short: lines, label: name ? `${name}, ${lines}` : lines };
}

/** The Places folder `path` is in (the longest that holds it) and which of the `noted` files are under it; null when it is in none. */
function placeOf(path: string | null, places: readonly string[], noted: readonly string[]): { readonly name: string; readonly noted: readonly string[] } | null {
  if (path === null) return null;
  let best: string | null = null;
  for (const root of places) {
    const r = root.replace(/[\\/]+$/, '');
    if ((path === r || path.startsWith(`${r}/`)) && (best === null || r.length > best.length)) best = r;
  }
  if (best === null) return null;
  const under = best;
  return { name: basename(under), noted: noted.filter((p) => p.startsWith(`${under}/`)) };
}

/** Every note of `paths` as one Markdown file: the text each quotes is read as a pane holds it, else from disk. */
async function notesFeedOf(handle: AppHandle, title: string, paths: readonly string[]): Promise<string> {
  const files: NotesOfFile[] = [];
  for (const path of paths) {
    // Each file is read and split in turn: the page is let paint between them, however many files have notes.
    await yieldToMain();
    const text = await textAt(handle, path).catch(() => '');
    files.push({ path, lines: linesOf(text), notes: notesFor(path) });
  }
  return notesFeed(title, files);
}

function tickedOf(handle: AppHandle): string[] {
  const places = handle.frame().left.stateOf('places') as { readonly sel?: ReadonlySet<string> } | undefined;
  if (!places?.sel?.size) return [];
  const known = new Set(handle.index.entries().map((e) => e.path));
  for (const p of handle.panes().panes) if (p.path()) known.add(p.path()!);
  return [...places.sel].filter((p) => known.has(p));
}

/** The tray's page is in front: Export is about the tray before anything else. */
const trayShown = (ctx: Ctx): boolean => ctx.pane()?.path() === TRAY_PAGE;

function job(ctx: Ctx): Job {
  const st = ctx.st;
  const doc = ctx.doc();
  // A file a viewer shows as bytes has no store: its path is the pane's.
  const shown = doc?.path ?? ctx.pane()?.path() ?? null;
  // A glance holds the start of the file: it is a look, not something to export. Enter opens the file whole.
  const glanced = isGlanceStore(doc?.store);
  const path = shown !== null && !isAppPage(shown) && !glanced ? shown : null;
  const store = glanced ? null : doc?.store ?? null;
  const kind = path ? kindOf(ctx, path) : null;
  const part = kind?.text ? partOf(ctx, store) : null;
  const ticked = tickedOf(ctx.handle);
  const tray = trayPieces().length;
  const noted = [...allNotes().keys()].filter((p) => !isUntitled(p) && (allNotes().get(p)?.length ?? 0) > 0).sort((a, b) => a.localeCompare(b)); // scale: one entry per file the reader noted
  const place = placeOf(path, ctx.places(), noted);
  const can = { file: path !== null, selection: part !== null, ticked: ticked.length > 0, tray: tray > 0, notes: noted.length > 0, placeNotes: (place?.noted.length ?? 0) > 0 };
  const what = st.what && can[st.what] ? st.what : defaultWhat(can, trayShown(ctx), ticked.length);
  const forms = what ? formsFor(what, kind) : [];
  const as = what ? chosenAs(what, forms, st.as[what]) : null;
  const fileName = path ? basename(path) : '';
  const sets = (ctx.handle.frame().store.state.sets ?? []) as readonly TabSet[];
  const base = what === 'ticked' ? bundleBase(ticked, sets) : what === 'tray' ? 'tray' : what === 'notes' ? 'notes' : what === 'placeNotes' ? `${place?.name ?? 'place'}-notes` : what === 'selection' && part ? `${stemOf(fileName)}-lines-${part.first}-${part.last}` : stemOf(fileName) || 'export';
  const name = as && what ? exportName(as, what, base, fileName) : base;
  return { what, path, store, kind, part, ticked, tray, noted, place, can, forms, as, base, name };
}

function subjectOf(J: Job): string {
  switch (J.what) {
    case 'file':
      return J.path ? basename(J.path) : '';
    case 'selection':
      return J.part?.short ?? '';
    case 'ticked':
      return `${plural(J.ticked.length, 'file', 'files')} ticked in Places`;
    case 'tray':
      return `${plural(J.tray, 'piece', 'pieces')} in the tray`;
    case 'notes':
      return `${plural(J.noted.length, 'file', 'files')} with notes`;
    case 'placeNotes':
      return `${plural(J.place?.noted.length ?? 0, 'file', 'files')} with notes in ${J.place?.name ?? 'the place'}`;
    default:
      return '';
  }
}

// ---- what a build reads ------------------------------------------------------------------------------------------

const storeOf = storeAt;

type ReadShell = EncodingShell & { readFile(path: string): Promise<Uint8Array>; peekFile?(path: string): Promise<Uint8Array> };

/** What is on disk for `path`, byte for byte: an open store's disk copy (`open`, its snapshot; the file's bytes, whatever its encoding), else the file read now. */
export async function diskBytes(shell: ReadShell, path: string, open: DocumentSnapshot | null): Promise<Uint8Array> {
  if (open) return bytesOnDisk(path, open.disk ?? open.buffer.bytes);
  return (shell.peekFile ?? shell.readFile).call(shell, path);
}

/** `path`'s text as the reader sees it: an open store's (unsaved edits included), else the closed file decoded as the shell detects it. */
export async function textOfFile(shell: ReadShell, path: string, open: DocumentSnapshot | null): Promise<string> {
  return pageText(open ? open.buffer.bytes : await textOfClosedBytes(shell, path, await diskBytes(shell, path, null)));
}

/** "As written" for `path`: an open file as it stands (unsaved edits included) in the file's own encoding, else the file's bytes. Rejects, saying why, when that encoding cannot hold the text. */
export async function asWrittenBytes(shell: ReadShell, path: string, open: DocumentSnapshot | null): Promise<Uint8Array> {
  return open ? fileBytesFor(shell, path, open.buffer.bytes) : diskBytes(shell, path, null);
}

const diskOf = (handle: AppHandle, path: string): Promise<Uint8Array> => diskBytes(handle.shell, path, storeOf(handle, path)?.snapshot() ?? null);

const textAt = (handle: AppHandle, path: string): Promise<string> => textOfFile(handle.shell, path, storeOf(handle, path)?.snapshot() ?? null);

const sizeOf = (handle: AppHandle, path: string): number => {
  const s = storeOf(handle, path)?.snapshot();
  if (s) return bytesOnDisk(path, s.disk ?? s.buffer.bytes).length;
  return handle.index.entries().find((e) => e.path === path)?.size ?? 0;
};

async function bundleFiles(handle: AppHandle, paths: readonly string[], at: ReadonlyMap<string, string>): Promise<BundleFile[]> {
  const out: BundleFile[] = [];
  for (const path of paths) {
    const disk = await diskOf(handle, path);
    const snap = storeOf(handle, path)?.snapshot();
    const dirty = snap?.dirty === true;
    const notes = notesFor(path);
    const text = pageText(snap ? snap.buffer.bytes : await textOfClosedBytes(handle.shell, path, disk));
    out.push({
      zip: at.get(path)!,
      name: basename(path),
      disk,
      dirty,
      patch: dirty && snap ? (changesOf(path, snap.disk, snap.buffer.bytes)?.patch ?? null) : null,
      notes: notes.length ? notesMarkdown(path, linesOf(text), notes) : null,
      noteCount: notes.length,
    });
  }
  return out;
}

/** Says what a bundle of `ticked` would hold and what would not work in it: the look under way or done for the same files as they are, else a new one. */
function lookAtBundle(ctx: Ctx, ticked: readonly string[]): NonNullable<ExportState['seen']> {
  const { handle, st } = ctx;
  const files = handle.names.listed();
  const { pointed } = st.opt;
  const key = [String(pointed), ...ticked.map((p) => `${storeOf(handle, p)?.snapshot().version ?? ''}:${p}`)].join('\n');
  const had = st.seen;
  if (had && had.key === key && had.files === files && !had.over) return had;
  const gone = (): boolean => {
    look.over ||= !look.held && (st.seen !== look || handle.frame().left.shown() !== 'export');
    return look.over;
  };
  const read = (path: string, left: () => boolean) => readPage(path, storeOf(handle, path), () => textAt(handle, path), { gone: left });
  // Begun after this draw: what it draws again would be drawn inside it.
  const done = new Promise<void>((begin) => setTimeout(begin, 0)).then(() => (gone() ? null : surveyBundle({ ticked, pointed, names: handle.names, read, gone })));
  // What the last look said stands until this one has been: a file saved nearby does not empty the list.
  const look: NonNullable<ExportState['seen']> = { key, files, done, survey: had?.key === key ? had.survey : null, held: false, over: false };
  st.seen = look;
  void done.then((survey) => {
    if (survey === null || st.seen !== look) return;
    look.survey = survey;
    ctx.redraw();
  });
  return look;
}

/**
 * What the reader said of the files that may hold secrets among `ticked`. For another choice of files, one let in is asked
 * about anew, and one kept out stays out.
 */
function saidOf(st: ExportState, ticked: readonly string[]): Map<string, boolean> {
  const of = ticked.join('\n');
  if (st.secrets.of !== of) st.secrets = { of, said: new Map([...st.secrets.said].filter(([, goes]) => !goes)) };
  return st.secrets.said;
}

/** The page of one file: its pane's article when it is open and shown, else its bytes read as Markdown or as lines. */
async function pageHtmlOf(handle: AppHandle, path: string, st: ExportState): Promise<string> {
  const pane = handle.panes().panes.find((p) => p.path() === path && !isGlanceStore(p.content.store()) && !p.content.viewer()?.owns(p.view.mode));
  if (pane) await pageStill(pane.view);
  // Another file may have come to the pane while the rows of this one were read.
  if (pane?.path() === path) {
    return pageHtml(pane.view.host.article, { range: null, folds: st.folds, notes: st.notes ? notesFor(path) : null, lineOf: lineOfIn(pane.content.store()?.snapshot().buffer.bytes ?? new Uint8Array()) });
  }
  return fileHtml(new TextEncoder().encode(await textAt(handle, path)), isMarkdownPath(path));
}

function lineOfIn(bytes: Uint8Array): (byte: number) => number {
  const starts = lineStarts(bytes);
  return (byte) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= byte) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
}

interface Built {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly text: string | null;
  readonly entries: readonly string[];
  /** What the reader asked for and is not in it, said once it is written. */
  readonly missing?: string;
}

async function build(ctx: Ctx, J: Job, peek: boolean): Promise<Built | string | null> {
  const { handle, st } = ctx;
  // What is built is what the reader has: Source text typed and not folded goes into each store first.
  await foldWholeStore(J.store);
  for (const p of J.ticked) await foldWholeStore(storeOf(handle, p));
  const pane = ctx.pane();
  const article = pane?.view.host.article ?? null;
  const colours = st.look === 'worn' && article ? lookColours(article) : PAPER;
  if (J.as === 'zip') {
    const listed = st.seen?.survey;
    const look = lookAtBundle(ctx, J.ticked);
    look.held ||= !peek;
    const survey = await look.done;
    // The reader has left the panel: nobody waits for the manifest, and it does not open over what they do now.
    const gone = (): boolean => peek && handle.frame().left.shown() !== 'export';
    if (survey === null || gone()) return null;
    const goes = packed(survey, st.opt, saidOf(st, J.ticked));
    const files = await bundleFiles(handle, goes.ticked, goes.layout.at);
    const pointed: ZipEntry[] = [];
    const lost: string[] = [];
    for (const path of goes.pointed) {
      try {
        pointed.push({ path: goes.layout.at.get(path)!, bytes: await diskOf(handle, path) });
      } catch {
        lost.push(basename(path));
      }
    }
    const pages: ZipEntry[] = [];
    if (st.opt.pages) for (const p of goes.ticked) pages.push({ path: `pages/${stemOf(basename(p))}.html`, bytes: enc.encode(htmlDocument({ title: basename(p), html: await pageHtmlOf(handle, p, { ...st, folds: 'open', notes: false }), colours: article ? lookColours(article) : PAPER })) });
    const ents = bundleEntries(files, st.opt, { pointed, pages });
    const { broken, at } = goes.layout;
    const held = goes.held.map((p) => basename(p));
    const man = await manifestOf(J.name, ents, leftOut(files, st.opt, survey.pointed.length, survey.unread, held, lost), st.opt.manifest, peek, brokenWords(broken, at));
    if (peek) return gone() ? null : man;
    const all = st.opt.manifest ? [...ents, { path: MANIFEST, bytes: enc.encode(man) }] : ents;
    const [one, ...more] = st.opt.pointed ? survey.unread : [];
    const missing = [
      one === undefined ? null : `the links of ${more.length ? `${more.length + 1} files` : one} could not be read, so files ${more.length ? 'they point' : 'it points'} to may be missing`,
      held.length ? `left out, as ${held.length === 1 ? 'it' : 'each'} may hold secrets: ${held.join(', ')}` : null,
      lost.length ? `could not be read and left out: ${lost.join(', ')}` : null,
      // Built before the list was there to be read.
      broken.length && !listed ? `${plural(broken.length, 'link', 'links')} in it will not work` : null,
    ].filter((x) => x !== null);
    return { name: J.name, bytes: zipStore(all), text: man, entries: all.map((e) => e.path), missing: missing.length ? missing.join(' · ') : undefined };
  }
  const store = J.store;
  const snap = store?.snapshot();
  let text: string | null = null;
  let bytes: Uint8Array | null = null;
  const range = J.what === 'selection' && J.part ? { start: J.part.start, end: J.part.end } : null;
  if (J.as === 'html') {
    if (!pane || !article || !store) return null;
    const page = await ofPage(ctx, pane, J.path, 'exported', (signal) => {
      const { bytes: shown } = store.snapshot().buffer; // unfolded: what was typed went in above, and these are the page's
      return pageHtml(article, { range, folds: st.folds, notes: st.notes ? notesFor(J.path!) : null, lineOf: lineOfIn(shown) }, signal);
    });
    if (!page) return null;
    text = htmlDocument({ title: stemOf(J.name), html: page.made, colours });
  } else if (J.as === 'html1') {
    const parts: string[] = [];
    for (const [i, p] of J.ticked.entries()) parts.push(`<section><p><small>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</small></p>\n${withIdPrefix(await pageHtmlOf(handle, p, st), `f${i + 1}-`)}</section>`);
    text = htmlDocument({ title: J.base, html: parts.join('\n'), colours });
  } else if (J.as === 'raw') {
    if (!snap) {
      if (!J.path) return null;
      bytes = await diskBytes(handle.shell, J.path, null);
    } else if (J.part && J.what === 'selection') bytes = linesBytes(snap.buffer.bytes, J.part.first, J.part.last).slice();
    else if (J.path) {
      try {
        bytes = await asWrittenBytes(handle.shell, J.path, snap);
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    } else bytes = snap.buffer.bytes;
  } else if (J.as === 'text') {
    if (!pane || !article) return null;
    const page = await ofPage(ctx, pane, J.path, 'exported', (signal) => pageWords(article, range, st.folds, signal));
    if (!page) return null;
    text = page.made;
  } else if (J.as === 'jsonl') {
    if (!snap || !J.path) return null;
    const table = deriveTable(snap.buffer.bytes, J.path);
    text = jsonLines(table.children.filter((r) => r.type === 'row').map((r) => (r.type === 'row' ? r.children.map((c) => c.value) : [])));
  } else if (J.as === 'md1') {
    const files: { path: string; text: string }[] = [];
    for (const p of J.ticked) files.push({ path: p, text: await textAt(handle, p) });
    text = joinedMarkdown(files);
  } else if (J.as === 'nmd') {
    if (J.what === 'placeNotes' && J.place) text = await notesFeedOf(handle, `Notes in ${J.place.name}`, J.place.noted);
    else text = await notesFeedOf(handle, 'Notes', J.noted);
  } else if (J.as === 'trmd') text = piecesAsMarkdown(trayPieces());
  else if (J.as === 'brief') text = briefOf(piecesAsMarkdown(trayPieces()), trayPieces().length);
  if (bytes === null) bytes = await utf8InSlices(text ?? '');
  if (text === null) {
    text = strictUtf8(bytes);
  }
  return { name: J.name, bytes, text, entries: [J.name] };
}

async function run(ctx: Ctx, how: 'save' | 'peek' | 'copy'): Promise<void> {
  if (ctx.st.busy) return;
  ctx.st.busy = how;
  ctx.redraw();
  try {
    await runJob(ctx, how);
  } finally {
    ctx.st.busy = undefined;
    ctx.redraw();
  }
}

/** How long the page may take before the reader is offered a way to stop. */
const STOP_AFTER_MS = 300;

/**
 * What `make` makes of the page of `path` in `pane`, once all of it can be taken: the rows of a long file are read to its
 * last first. A Stop stands beside the button when it takes long. Null, and the reader told what was not done, when they
 * pressed it, or another file had come to the pane by the time this one was ready.
 */
async function ofPage<T>(ctx: Ctx, pane: PaneView, path: string | null, done: 'printed' | 'exported', make: (signal: AbortSignal) => T | Promise<T>): Promise<{ readonly made: T } | null> {
  const { st } = ctx;
  const stopping = new AbortController();
  const { signal } = stopping;
  const offer = setTimeout(() => {
    st.stop = () => stopping.abort();
    ctx.redraw();
  }, STOP_AFTER_MS);
  const stopped = new Promise<'stopped'>((resolve) => signal.addEventListener('abort', () => resolve('stopped')));
  const making = async (): Promise<{ readonly made: T } | 'stopped' | 'left'> => {
    await pageStill(pane.view);
    if (signal.aborted) return 'stopped';
    return pane.path() === path ? { made: await make(signal) } : 'left';
  };
  try {
    const got = await Promise.race([making(), stopped]);
    if (typeof got !== 'string') return got;
    if (got === 'stopped') notify({ kind: 'info', text: `Stopped · nothing was ${done}`, fades: true });
    else notify({ kind: 'refused', text: `${basename(path ?? '')} is not ${done} · another page took its place before it was ready` });
    return null;
  } finally {
    clearTimeout(offer);
    if (st.stop) {
      st.stop = undefined;
      ctx.redraw();
    }
  }
}

async function runJob(ctx: Ctx, how: 'save' | 'peek' | 'copy'): Promise<void> {
  const J = job(ctx);
  const { handle, st } = ctx;
  if (!J.as || !J.what) return;
  if (J.as === 'pdf') {
    const pane = ctx.pane();
    if (!pane) return;
    await ofPage(ctx, pane, J.path, 'printed', () => {
      notify({ kind: 'info', text: 'The page is with the system’s print · choose Save as PDF there · nothing is sent anywhere', fades: true });
      printPane({ host: pane.host, article: pane.view.host.article }, { colours: st.look === 'worn' ? 'look' : 'paper', paper: st.paper, folds: st.folds, notes: st.notes, range: J.what === 'selection' && J.part ? { start: J.part.start, end: J.part.end } : null });
    });
    return;
  }
  let out: Built | string | null;
  try {
    out = await build(ctx, J, how === 'peek');
  } catch (e) {
    notify(e instanceof ZipTooLarge ? { kind: 'refused', text: `${J.name} is not built · ${e.message} · nothing was written` } : { kind: 'error', text: `Could not build ${J.name} · ${e instanceof Error ? e.message : String(e)} · nothing was written` });
    return;
  }
  if (out === null) return;
  if (typeof out === 'string') {
    // A peek: the manifest beside, as a scratch page; nothing is built or written.
    const here = handle.panes().focused;
    await handle.panes().openScratch(enc.encode(out), { label: `${J.name}, the manifest (a peek)`, beside: true, onLanded: () => handle.panes().focus(here) });
    notify({ kind: 'info', text: 'The manifest, before anything is built · nothing is written', fades: true });
    return;
  }
  if (how === 'copy') {
    if (out.text === null) return;
    st.last = { ...out, path: null };
    await writeCopy(buildAppContext(handle), { text: out.text }, `Copied ${stemOf(out.name)}: ${kb(out.bytes.length)} of text · nothing is sent anywhere`);
    return;
  }
  const path = await saveExport(handle, out.name, out.bytes, J.what === 'ticked' ? (J.ticked[0] ?? null) : J.path, out.missing);
  if (path) st.last = { ...out, path };
}

// ---- the panel ---------------------------------------------------------------------------------------------------

function wire(ctx: Ctx): void {
  if (ctx.st.wired) return;
  ctx.st.wired = true;
  const again = (): void => ctx.redraw();
  onTray(again);
  onNotes(again);
  onChangesSummary(again);
  ctx.handle.selection.onChange(() => {
    // The cursor moved: draw again only when the part Export names is no longer the one on the page.
    const part = partOf(ctx, ctx.doc()?.store ?? null);
    const key = part ? `${part.start}-${part.end}` : '';
    if (key !== ctx.st.selKey) ctx.redraw();
  });
}

const bold = (text: string, on: boolean): Node => (on ? h('b', '', text) : document.createTextNode(text));

/** The most links that will not work drawn in the panel; the manifest has them all. */
const LINKS_DRAWN = 20;

/** What the reader would give away, and what will not work once it is unpacked: said above Build. */
function beforeBuild(ctx: Ctx, survey: Survey | null, goes: Packed | null, said: Map<string, boolean>): HTMLElement[] {
  if (survey === null || goes === null) return [hint('Looking at where their links lead…')];
  const { handle } = ctx;
  const out: HTMLElement[] = [];
  const held = new Set(goes.held);
  const own = new Set(survey.ticked);
  if (goes.secrets.length) out.push(sec('May hold secrets', held.size === 0 ? 'going in' : held.size === goes.secrets.length ? 'left out' : `${held.size} left out`));
  for (const path of goes.secrets) {
    const flip = (): void => {
      said.set(path, held.has(path));
      ctx.redraw();
    };
    out.push(row({ k: `x:${path}`, pre: ck(!held.has(path)), nm: basename(path), red: true, as: held.has(path) ? 'left out' : 'going in', title: path, lines: [[own.has(path) ? 'You ticked it in Places' : 'A page here points to it: tick it to put it in']], what: basename(path), run: flip, tick: flip, go: held.has(path) ? 'put in' : 'leave out' }));
  }
  const { broken, at } = goes.layout;
  if (broken.length) out.push(sec('Links that will not work', plural(broken.length, 'link', 'links')));
  for (const [i, b] of broken.slice(0, LINKS_DRAWN).entries()) out.push(row({ k: `l:${i}`, nm: b.written, as: basename(b.page), title: `In ${at.get(b.page) ?? basename(b.page)}: ${b.written} ${BROKEN_WORDS[b.why]}`, lines: [[BROKEN_WORDS[b.why]]], what: b.written, go: 'open the page it is in', run: () => void handle.open(b.page) }));
  if (broken.length > LINKS_DRAWN) out.push(hint(`And ${(broken.length - LINKS_DRAWN).toLocaleString('en-GB')} more: Peek the manifest lists them.`));
  if (survey.unread.length) out.push(hint(`The links of ${survey.unread.join(', ')} could not be read, so what they need is not known.`));
  return out;
}

function render(ctx: Ctx, body: HTMLElement): void {
  wire(ctx);
  const { st, handle } = ctx;
  const J = job(ctx);
  st.selKey = J.part ? `${J.part.start}-${J.part.end}` : '';
  if (!J.what) {
    // A glance holds only the start of a file, which is not what the reader would mean to export.
    body.append(emptyFor(ctx, 'export', isGlanceStore(ctx.doc()?.store) ? GLANCE_CUT : undefined));
    return;
  }
  const pick = (id: ExportWhat) => (): void => {
    st.what = id;
    ctx.redraw();
  };
  const what = (id: ExportWhat, label: string, pv: string): HTMLElement => {
    const ok = J.can[id];
    return row({ k: `w:${id}`, pre: rd(J.what === id), nm: bold(label, J.what === id), pv, cls: ok ? '' : 'dim', what: label, go: 'choose', ...(ok ? { run: pick(id), tick: pick(id) } : {}) });
  };
  body.append(
    sec('What', 'never changes a file'),
    what('file', 'This file', J.path ? basename(J.path) : 'no file here'),
    what('selection', 'The selection', J.part?.label ?? 'nothing selected'),
    what('ticked', 'The files ticked in Places', J.ticked.length ? `${J.ticked.length} · ${kb(J.ticked.reduce((n, p) => n + sizeOf(handle, p), 0))}` : 'none ticked'),
    what('tray', 'The tray', J.tray ? plural(J.tray, 'piece', 'pieces') : 'empty'),
    what('notes', 'Every note', J.noted.length ? plural(J.noted.length, 'file', 'files') : 'none written'),
    what('placeNotes', J.place ? `The notes in ${J.place.name}` : 'The notes in this place', J.place?.noted.length ? plural(J.place.noted.length, 'file', 'files') : J.place ? 'none written' : 'no place here'),
  );

  const form = J.forms.find((f) => f.id === J.as);
  const textual = J.as ? isTextual(J.as, J.kind) : false;
  const primary = st.busy === 'save' ? (J.as === 'zip' ? 'Building…' : J.as === 'pdf' ? 'Reading the page…' : 'Saving…') : J.as === 'zip' ? `Build ${J.name}` : (form?.act ?? `Save ${J.name}…`);
  const go = (): void => void run(ctx, 'save');
  const peek = (): void => void run(ctx, 'peek');
  const copy = (): void => void run(ctx, 'copy');
  const pickAs = (id: ExportAs) => (): void => {
    if (J.what) st.as[J.what] = id;
    ctx.redraw();
  };
  body.append(sec('As', ''));
  for (const f of J.forms) {
    const on = f.id === J.as;
    const act = J.as === 'zip' ? 'build it' : J.as === 'pdf' ? 'print it' : 'save it';
    body.append(
      row({
        k: `a:${f.id}`,
        pre: rd(on),
        nm: bold(f.label, on),
        ...(f.pv.length > 22 ? { as: f.pv } : { pv: f.pv }),
        what: f.label,
        go: 'choose',
        run: pickAs(f.id),
        tick: pickAs(f.id),
        verbs: (): (Verb | null)[] => (on ? [['Enter', act, go], J.as === 'zip' ? ['p', 'peek the manifest', peek] : null, textual ? ['c', 'copy instead', copy] : null, ['o', 'choose', pickAs(f.id)]] : [['o', 'choose', pickAs(f.id)]]),
      }),
    );
  }

  if (J.as === 'zip') {
    const o = st.opt;
    const flip = (key: keyof BundleOptions) => (): void => {
      o[key] = !o[key];
      ctx.redraw();
    };
    const box = (key: keyof BundleOptions, label: string, extra: { n?: number; as?: string }): HTMLElement => row({ k: `b:${key}`, pre: ck(o[key]), nm: label, what: label, ...extra, run: flip(key), tick: flip(key), go: o[key] ? 'leave out' : 'put in' });
    const { survey } = lookAtBundle(ctx, J.ticked);
    const secrets = saidOf(st, J.ticked);
    const goes = survey && packed(survey, o, secrets);
    const notes = J.ticked.reduce((n, p) => n + notesFor(p).length, 0);
    const dirty = J.ticked.filter((p) => hasUnsavedAt(handle, p)).length;
    const size = J.ticked.reduce((n, p) => n + sizeOf(handle, p), 0);
    body.append(
      sec('In the bundle', `${kb(size)} before packing`),
      row({ k: 'b:files', pre: ck(true), nm: 'The files, byte for byte', n: goes ? goes.ticked.length : J.ticked.length, go: 'always in', run: () => notify({ kind: 'info', text: 'The files themselves are always in the bundle, as they are on disk', fades: true }) }),
      box('manifest', 'A manifest', { as: 'paths, sizes, checksums' }),
      box('notes', 'Your notes on them', { n: notes }),
      box('patches', 'Unsaved changes, as patches', { n: dirty }),
      box('pointed', 'The files they point to', survey ? { n: survey.pointed.length } : {}),
      box('pages', 'A web page of each', { as: 'in the look worn' }),
    );
    for (const told of beforeBuild(ctx, survey, goes, secrets)) body.append(told);
    body.append(btns({ label: primary, pri: true, disabled: !!st.busy || goes?.layout.at.size === 0, run: go }, { label: st.busy === 'peek' ? 'Making the manifest…' : 'Peek the manifest', run: peek }));
  } else if (J.as === 'html' || J.as === 'pdf' || J.as === 'html1') {
    const seg = (key: 'look' | 'paper' | 'folds', items: readonly (readonly [string, string])[], label: string): HTMLElement => {
      const set = (v: string): void => {
        (st as unknown as Record<string, string>)[key] = v;
        ctx.redraw();
      };
      const ids = items.map((x) => x[0]);
      return row({ k: `s:${key}`, nm: label, post: sg(items, st[key], set, label), go: 'next', run: () => set(ids[(ids.indexOf(st[key]) + 1) % ids.length]!) });
    };
    const flipNotes = (): void => {
      st.notes = !st.notes;
      ctx.redraw();
    };
    body.append(sec('Set as', ''), seg('look', [['worn', 'The look worn'], ['plain', 'Plain']], 'Look'));
    if (J.as === 'pdf') body.append(seg('paper', [['A4', 'A4'], ['Letter', 'Letter']], 'Paper'));
    body.append(
      seg('folds', [['shown', 'as shown'], ['open', 'open']], 'Folded sections'),
      row({ k: 's:notes', nm: 'Your notes in the margin', post: tog(st.notes, flipNotes, 'Your notes in the margin'), run: flipNotes, tick: flipNotes, go: st.notes ? 'leave them out' : 'put them in' }),
      btns({ label: primary, pri: true, disabled: !!st.busy, run: go }, st.stop ? { label: 'Stop', run: st.stop } : null),
    );
  } else if (J.as) body.append(btns({ label: primary, pri: true, disabled: !!st.busy, run: go }, st.stop ? { label: 'Stop', run: st.stop } : textual ? { label: 'Copy instead', run: copy } : null));
  if (J.as === 'pdf' && st.look === 'worn' && !paintsWholeSheet()) body.append(hint('This system’s print cannot put a dark ground under the whole sheet, so a dark look prints as Plain.'));
  body.append(hint(J.as === 'pdf' ? 'Goes to the system’s print, where Save as PDF makes the file. Nothing is sent anywhere.' : 'Saved where you choose. Nothing is sent anywhere.'));
}

const panel: PanelDef<ExportState> = {
  id: 'export',
  rest: 'What, as what, then its options. Nothing here changes a file.',
  init: () => ({ what: null, as: {}, opt: { manifest: true, notes: true, patches: false, pointed: false, pages: false }, look: 'worn', folds: 'shown', notes: false, paper: 'A4', last: null, secrets: { of: '', said: new Map() } }),
  take(ctx, arg) {
    const a = arg as { readonly what?: ExportWhat; readonly as?: ExportAs } | null;
    if (a?.what) ctx.st.what = a.what;
    if (a?.what && a.as) ctx.st.as[a.what] = a.as;
  },
  subject: (ctx) => subjectOf(job(ctx)),
  render,
  commands(): readonly Command[] {
    return [
      {
        id: 'export.bundle',
        title: 'Export: build a bundle of the ticked files',
        group: 'document',
        when: () => true,
        async run() {
          const handle = appHandle();
          if (!handle) return;
          if (tickedOf(handle).length === 0) {
            notify({ kind: 'info', text: 'Nothing is ticked in Places · Space ticks a file there', fades: true });
            return;
          }
          handle.frame().left.show('export', { what: 'ticked', as: 'zip' });
        },
      },
    ];
  },
};

export default panel;
