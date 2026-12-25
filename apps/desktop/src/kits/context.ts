// A kit's context: what a kit's page or panel is given to act in the app, and all it is given. It opens a path, here or
// beside; says a notice; runs a command by id; reads the focused document and the places; lists and reads on rest the
// folders the reader goes into in the explorer (`files`). It holds no app handle and
// hands none out, so a kit reaches only what it is passed, and each new page or panel is given this one narrow
// context instead of inventing its own. The composition root builds it once from the handle (`kitContextOf`); the
// left frame spreads it into a panel's context (left/panel-context.ts), the open path hands it to a page.
import type { AppHandle } from '../app-types.ts';
import { pageText, textOfPath } from '../document/encoding.ts';
import type { DocumentStore } from '../document/store.ts';
import { storeFor } from '../changes/state.ts';
import { asTyped } from '../commands/edits.ts';
import { buildAppContext } from '../selection/bind.ts';
import { writeCopy } from '../commands/copy-write.ts';
import { canRun, runCommand } from '../frame/branches/run.ts';
import { byteOfLine } from '../line/refs.ts';
import { intend } from '../frame/intent.ts';
import { notify } from '../notices/index.ts';
import { basename, normalizePath } from '@marxy/core/src/index-model/paths.ts';
import { folderOf, type KitFolder } from './context-folder.ts';
import { glanceOf, type KitGlance } from './context-glance.ts';
import { lookOf, type KitLook } from './context-look.ts';
import { namesOf, type KitNames } from './context-names.ts';
import { sidePanelOf, type KitSidePanel } from './context-side.ts';
import type { BrowseListing, Computer, FileStat, ImageFacts } from '@marxy/shell-api';
import { fileEnvOf } from '../files/env-of.ts';
import { fileMenu, type FileRow } from '../files/menu.ts';

/** The focused pane's open document: its path and its store. */
export interface KitDoc {
  readonly path: string;
  readonly store: DocumentStore;
}

/** Where `open` shows a file: beside the focused pane, and at a line (1-based) rather than at its kept place. */
export interface KitOpen {
  readonly beside?: boolean;
  readonly line?: number;
  /** Navigate this pane's own page: the tab shows `path` in place of what it showed, and the step is kept for Back and Forward. */
  readonly here?: boolean;
}

/**
 * The explorer's calls to the shell, and no others: a folder the reader went into is marked browsed, then listed, its
 * entries stat'ed and a file directly in it read on rest (the shell's rule: flat, never a write). A call given a signal
 * that aborts rejects with an `AbortError`, and what the shell answers after is dropped.
 */
export interface KitFiles {
  /** This computer: the reader's home folder and its volumes, startup volume first. */
  computer(): Promise<Computer>;
  /** Marks `dir` browsed for a gesture of the reader's (a key, a click, a crumb, a restored tab); its canonical path. */
  mark(dir: string): Promise<string>;
  /** The folder's entries, hidden names, links and entries with no access flagged; at most 100,000, with the count. */
  list(dir: string, signal?: AbortSignal): Promise<BrowseListing>;
  /** The folder's entries again, or null when the `known` stamp of an earlier listing still holds: no name in it changed. */
  again(dir: string, known: string, signal?: AbortSignal): Promise<BrowseListing | null>;
  /** Calls `cb` with the path of each file Marxy itself has just written; returns what stops it. */
  onWritten(cb: (path: string) => void): () => void;
  /** One entry's facts; null when it is not there. */
  stat(path: string): Promise<FileStat | null>;
  /** At most `max` bytes (2 MB at most) from the start of a file directly in a browsed folder. */
  rest(path: string, max: number, signal?: AbortSignal): Promise<Uint8Array>;
  /** What an image is from its own header (`ImageFacts`); null when the shell does not know it. Only for files in a place. */
  imageFacts(path: string): Promise<ImageFacts | null>;
  /** Lets the webview draw the images directly in `dir`: refused (it rejects) for a folder outside the places; the shell also refuses a drive root or the home folder. */
  allowPictures(dir: string): Promise<void>;
  /** A URL the webview draws the image at `path` from, for a file in a place. */
  fileUrl(path: string): string;
}

export interface KitContext {
  /** Opens `path` in the focused pane, or in the pane beside it, at `line` when given. Resolves once the open has been asked for. */
  open(path: string, o?: KitOpen): Promise<void>;
  /** A notice in the focused pane that fades, as a command's outcome does. */
  say(text: string): void;
  /** Runs the registered command `id` in the focused pane's context; false when there is none or it cannot run now. */
  run(id: string): Promise<boolean>;
  /** The focused pane's document; null when it shows a page of the app's own or nothing. */
  doc(): KitDoc | null;
  /** The folders in Places, in their order. */
  places(): readonly string[];
  /** Puts `text` on the pasteboard and says `said` (the copy path every copy takes); false when the shell refused. */
  copy(text: string, said: string): Promise<boolean>;
  /** The text of `path` as a pane holds it now (unsaved changes too), else the file on disk in the encoding it is read in when opened; null when neither can be read. */
  textOf(path: string): Promise<string | null>;
  /**
   * Writes `text` as a new Markdown file `stem.md` in `dir` (`stem-2.md` and on when that is taken): never over a file, and
   * only in a folder inside one of the places (a folder elsewhere is refused with a notice), and `stem` is one file name (a separator, `..` or a drive in it is refused). The path written, or null when it
   * could not be, with the reader told why.
   */
  writeNew(dir: string, stem: string, text: string): Promise<string | null>;
  /** The explorer's listing and read on rest (`KitFiles`). */
  readonly files: KitFiles;
  /** What a file goes by: a session's own title, for the rows on screen (`KitNames`). */
  readonly names: KitNames;
  /** The explorer's glance in the Side (`KitGlance`): shown, followed and given back, with the Side as it was. */
  readonly glance: KitGlance;
  /** What the explorer does with the folder it is in: add it as a place, find in it, compare a file with the one beside (`KitFolder`). */
  readonly folder: KitFolder;
  /** A kit's panel in the Side (`KitSidePanel`): drawn in front of what is beside, which comes back when it leaves. */
  readonly side: KitSidePanel;
  /** What Look asks of the window beyond the page it paints (`KitLook`): the tabs, the Column setting, a language's own colours, the keys handed on. */
  readonly look: KitLook;
  /**
   * A right-click (or the menu key) in `el` opens the file menu (files/menu.ts) for the file or folder `at` names under
   * it, as a row of the columns has it; `at` answers null where nothing is a file, and the right-click goes on outward.
   * Returns what takes it back, called when the page goes.
   */
  fileMenu(el: Element, at: (target: Element) => KitFileAsk | null): () => void;
}

/** The file or folder a kit's right-click is about, and the kit's own rows in its menu (a column's Glance). */
export interface KitFileAsk {
  readonly path: string;
  readonly folder?: boolean;
  /** Kept online, not on the disk: the menu keeps only Open, which says it fetches, and what reads nothing. */
  readonly online?: boolean;
  readonly own?: readonly FileRow[];
}

/** The context's members, all of them: a test holds the context to these, so a new one is a decision made here. */
export const KIT_CONTEXT_KEYS = ['open', 'say', 'run', 'doc', 'places', 'copy', 'textOf', 'writeNew', 'files', 'names', 'glance', 'folder', 'side', 'look', 'fileMenu'] as const satisfies readonly (keyof KitContext)[];

/** The byte line `line` (1-based) of `path` starts at, read from the pane that holds it; null when none does yet. */
function byteAt(path: string, line: number): number | null {
  const bytes = storeFor(path)?.snapshot().buffer.bytes;
  return bytes ? (byteOfLine(bytes, Math.max(1, line)) ?? 0) : null;
}

/** A path as places are compared: slashes forward, no trailing slash, a drive letter in upper case. */
const placeKey = (path: string): string => normalizePath(path).replace(/^[a-z]:/, (d) => d.toUpperCase());

/**
 * Whether `folder` is one of `places` or inside one: a folder that only starts with a place's name is not, and a path with
 * a `.` or `..` part is never in one (the shell would resolve it to some other folder). Both sides are compared as
 * `placeKey` spells them, so a backslash or a lower-case drive letter does not matter.
 */
export function inPlace(folder: string, places: readonly string[]): boolean {
  const at = placeKey(folder);
  if (at.split('/').some((part) => part === '.' || part === '..')) return false;
  return places.some((r) => {
    const root = placeKey(r);
    return at === root || at.startsWith(root.endsWith('/') ? root : `${root}/`);
  });
}

/** The explorer's calls (`KitFiles`) over the handle's shell, read when each call runs. */
export const KIT_FILES_KEYS = ['computer', 'mark', 'list', 'again', 'onWritten', 'stat', 'rest', 'allowPictures', 'imageFacts', 'fileUrl'] as const satisfies readonly (keyof KitFiles)[];

function aborted(): Error {
  return new DOMException('the explorer moved on', 'AbortError');
}

/** `start()` unless `signal` aborts first: it is never started once aborted, and what it answers after an abort is dropped. */
function until<T>(start: () => Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return start();
  if (signal.aborted) return Promise.reject(aborted());
  const work = start();
  return new Promise<T>((resolve, reject) => {
    const stop = (): void => reject(aborted());
    signal.addEventListener('abort', stop, { once: true });
    work.then(
      (v) => { signal.removeEventListener('abort', stop); resolve(v); },
      (e: unknown) => { signal.removeEventListener('abort', stop); reject(e); },
    );
  });
}

function filesOf(handle: AppHandle): KitFiles {
  return Object.freeze({
    computer: () => handle.shell.computer(),
    mark: (dir: string) => handle.shell.markBrowsed(dir),
    list: (dir: string, signal?: AbortSignal) => until(() => handle.shell.browseDir(dir), signal),
    again: (dir: string, known: string, signal?: AbortSignal) => until(() => handle.shell.browseAgain(dir, known), signal),
    onWritten: (cb: (path: string) => void) => handle.shell.onWritten?.(cb) ?? (() => {}),
    stat: (path: string) => handle.shell.stat(path),
    rest: (path: string, max: number, signal?: AbortSignal) => until(() => handle.shell.readRest(path, max), signal),
    async allowPictures(dir: string) {
      // Only a folder in a place: the shell is never told of any other, whatever the page asks.
      if (!inPlace(dir, handle.index.roots())) throw new Error(`${dir} is not in a place`);
      await handle.shell.allowAssetScope(dir);
    },
    imageFacts: (path: string) => handle.shell.imageFacts(path),
    fileUrl: (path: string) => handle.shell.fileUrl(path),
  });
}

/** The kit context over the app: each call reads the handle when it runs, so it is built once and stays true. */
export function kitContextOf(handle: AppHandle): KitContext {
  const context: KitContext = Object.freeze({
    files: filesOf(handle),
    names: namesOf(handle, (path) => inPlace(path, handle.index.roots())),
    glance: glanceOf(handle),
    folder: folderOf(handle, (folder) => inPlace(folder, handle.index.roots())),
    side: sidePanelOf(handle, () => context),
    look: lookOf(handle),
    async open(path: string, o?: KitOpen) {
      const where = o?.beside ? { target: 'other' as const } : {};
      if (o?.here && !o.beside) intend(handle.panes().focused.host, path, 'here');
      if (o?.line === undefined) return handle.open(path, where);
      // A line is a byte offset only once the file's bytes are here: open it first when no pane holds it yet.
      let at = byteAt(path, o.line);
      if (at === null) {
        await handle.open(path, where);
        at = byteAt(path, o.line);
        if (at === null) return;
        // Opened beside, the file's pane took the focus: it is now "here", and beside would be back where we started.
        if (handle.panes().focused.path() === path) return handle.open(path, { at });
      }
      await handle.open(path, { ...where, at });
    },
    say: (text: string) => void notify({ kind: 'info', fades: true, text }),
    async run(id: string) {
      if (!canRun(handle, id)) return false;
      await runCommand(handle, id);
      return true;
    },
    doc() {
      const pane = handle.panes().focused;
      const path = pane.path();
      const store = pane.content.store();
      return path !== null && store ? { path, store } : null;
    },
    places: () => handle.index.roots(),
    fileMenu: (el: Element, at: (target: Element) => KitFileAsk | null) =>
      handle.contextMenus().provideMenu(el, ({ target }) => {
        const ask = at(target);
        if (!ask) return undefined;
        const menu = fileMenu(ask, 'column', fileEnvOf(handle));
        return { label: menu.label, rows: menu.rows };
      }),
    copy: (text: string, said: string) => writeCopy(buildAppContext(handle), { text }, said),
    async textOf(path: string) {
      const store = storeFor(path);
      if (store) return (await asTyped(store)).buffer.text;
      try {
        return pageText(await textOfPath(handle.shell, path, null));
      } catch {
        return null;
      }
    },
    async writeNew(dir: string, stem: string, text: string) {
      const folder = dir.replace(/[\\/]+$/, '');
      // A stem is one file name: a separator, `..` or a drive would carry the file out of the folder checked below.
      if (stem === '' || /[\\/:]|\.\./.test(stem)) {
        notify({ kind: 'refused', text: `${stem} is not a file name · nothing was written` });
        return null;
      }
      if (!inPlace(folder, handle.index.roots())) {
        notify({ kind: 'refused', text: `${basename(folder) || folder} is not in a place · nothing was written · add its folder to Places first` });
        return null;
      }
      const bytes = new TextEncoder().encode(text);
      for (let n = 1; n <= 200; n++) {
        const path = `${folder}/${stem}${n === 1 ? '' : `-${n}`}.md`;
        // A name that is taken is left alone: it is not marked, so the file under it stays as unread as it was.
        if ((await handle.shell.stat(path).catch(() => null)) !== null) continue;
        try {
          // The reader asked for this file to be made: only this name is theirs, though its folder (an index root) is read-only.
          await handle.shell.markOpened?.(path).catch(() => undefined);
          await handle.shell.writeFileNew(path, bytes);
          return path;
        } catch (e) {
          if ((e as { code?: unknown })?.code === 'exists' || /exists/i.test(String((e as { message?: unknown })?.message ?? e))) continue;
          notify({ kind: 'error', text: `Could not write ${basename(path)}: ${String((e as { message?: unknown })?.message ?? e)} · nothing was written` });
          return null;
        }
      }
      return null;
    },
  });
  return context;
}
