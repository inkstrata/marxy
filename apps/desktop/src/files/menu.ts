// The file menu: the one answer to what can be done to a file, wherever it is shown (Places, a tab, a crumb, the page's
// head, the file card, a search hit's file, a link to it, a row of the columns). Only the Do group changes with the
// place: Open where the file is a row to open, Show on a tab not in front, nothing where it is already the page; Go is
// the link's own. The rest is the same everywhere, in the menu's one order, and a verb that cannot run is left out,
// never drawn grey. A folder, an archive's entry, a file kept online and ticked rows have their own shapes. Pure: it
// reads nothing and draws nothing; each row runs through the calls it is given (`FileEnv`).
import { openRun } from '../document/open-run.ts';
import type { ContextMenu } from '../menu/context.ts';
import type { MenuGroup, VerbMenuRow } from '../selection/verb-menu.ts';
import { FILE_COMMANDS, type FileCommand, type FileEnv, type FileTarget } from './commands.ts';

export { revealWords, type FileEnv, type FileOs, type FileTarget } from './commands.ts';

/** Where a file is shown, which decides its Do group and the few rows only one place has. */
export type FilePlace = 'places' | 'tab' | 'crumb' | 'head' | 'card' | 'search' | 'column' | 'link';

/** A row a surface adds of its own (Places' Tick, the head's Back and Forward), placed in its group. */
export interface FileRow {
  readonly title: string;
  readonly run: () => void;
  readonly group?: MenuGroup;
  /** The row's key where the surface hears it (`o`, `Space`). */
  readonly bind?: string;
  /** A chord from the keymap (`Alt+W`). */
  readonly chord?: string;
  readonly detail?: string;
  readonly wait?: boolean;
}

/** A tab's own rows: Close and the rest, which only a tab has. */
export interface TabCloseRows {
  close(): void;
  readonly closeChord?: string;
  /** Present when there are others to close. */
  others?(): void;
  /** Present when there are tabs to its right. */
  right?(): void;
  /** Present when a closed tab can come back. */
  reopen?(): void;
  readonly reopenChord?: string;
}

/** The file, and what the place showing it adds. */
export interface FileAsk extends FileTarget {
  /** On a tab: it is in front of its pane, so Show would do nothing. */
  readonly front?: boolean;
  /** On a glance tab: Keep as a tab keeps it. */
  readonly keep?: () => void;
  /** In Places' list of open files: Take off the list. */
  readonly takeOff?: () => void;
  /** On a tab: its Close rows. */
  readonly close?: TabCloseRows;
  /** The surface's own rows, each in its group. */
  readonly own?: readonly FileRow[];
}

/** A row of the file menu as built: a menu row, and the key it answers to where the place hears keys. */
export interface FileMenuRow extends VerbMenuRow {
  readonly bind?: string;
}

/** The file menu as built: what the right-click's owner opens, its rows with their keys. */
export interface FileMenu extends ContextMenu {
  readonly rows: readonly FileMenuRow[];
}

/** The places that hear a file row's letters (`o`, `c`, `~`…): the menu shows them there, and only there. */
const LETTERS: Readonly<Partial<Record<FilePlace, ReadonlySet<string>>>> = {
  places: new Set(['o', 'O', 'r', 'c', 'e', '~', 'i', 'm', 'd', 'Space']),
  column: new Set(['o', 'O', 'c', '~', 'Space']),
};

/** A letter as the menu writes it: a capital is Shift and the letter. */
const chordOf = (bind: string): string => (bind.length === 1 && bind !== bind.toLowerCase() ? `Shift+${bind}` : bind);

/** The menu's head: a file's name, a folder's with a slash after it. */
export function fileHead(path: string, folder = false): string {
  const name = path.replace(/[\\/]+$/, '').split(/[\\/]/).at(-1) || path;
  return folder ? `${name}/` : name;
}

interface Builder {
  readonly rows: FileMenuRow[];
  add(row: { title: string; run: () => void; group: MenuGroup; key: string; bind?: string; chord?: string; detail?: string; wait?: boolean }): void;
  command(cmd: FileCommand, group: MenuGroup, o?: { bind?: string; wait?: boolean }): void;
}

function builder(file: FileTarget, place: FilePlace, env: FileEnv): Builder {
  const letters = LETTERS[place];
  const rows: FileMenuRow[] = [];
  const add: Builder['add'] = (r) => {
    const heard = r.bind !== undefined && letters?.has(r.bind) === true;
    rows.push({
      command: null,
      title: r.title,
      run: r.run,
      group: r.group,
      key: r.key,
      // A chord the row names (Enter, a keymap's) is what it shows; else its letter, where the place hears it.
      ...(heard ? { bind: r.bind } : {}),
      ...(r.chord !== undefined ? { chord: r.chord } : heard ? { chord: chordOf(r.bind!) } : {}),
      ...(r.detail === undefined ? {} : { detail: r.detail }),
      ...(r.wait === true ? { wait: true } : {}),
    });
  };
  return {
    rows,
    add,
    command(cmd, group, o = {}) {
      if (!cmd.when(file, env)) return;
      add({ title: cmd.title(file, env), run: () => cmd.run(file, env), group, key: cmd.id, ...o });
    },
  };
}

function ownRows(b: Builder, own: readonly FileRow[] | undefined, group: MenuGroup): void {
  own?.forEach((r, i) => {
    if ((r.group ?? 'do') !== group) return;
    b.add({ title: r.title, run: r.run, group, key: `file.own.${i}`, ...(r.bind === undefined ? {} : { bind: r.bind }), ...(r.chord === undefined ? {} : { chord: r.chord }), ...(r.detail === undefined ? {} : { detail: r.detail }), ...(r.wait ? { wait: true } : {}) });
  });
}

/** The Do group's first row by place: Open where the file is a row to open; Show on a tab behind; none where it is the page. */
function doRow(b: Builder, ask: FileAsk, place: FilePlace, env: FileEnv): void {
  const { path } = ask;
  if (ask.folder) {
    b.add({ title: 'Open in columns', run: () => env.openInColumns(path), group: 'do', key: 'file.open-in-columns', bind: 'o', chord: 'Enter' });
    b.add({ title: 'Search here', run: () => env.searchHere(path), group: 'do', key: 'file.search-here', bind: 'f' });
    return;
  }
  if (place === 'tab') {
    if (!ask.front) b.add({ title: 'Show', run: () => env.open(path), group: 'do', key: 'file.show' });
    return;
  }
  if (place === 'places' || place === 'search' || place === 'column') {
    // A file kept online is fetched when it opens: the one verb it keeps says so.
    b.add({ title: 'Open', run: () => env.open(path), group: 'do', key: 'file.open', bind: 'o', ...(ask.online ? { detail: 'fetches it' } : {}) });
  }
}

/**
 * The file menu for `ask` shown in `place`: its head names the file, and its rows are section 5's, each left out where it
 * cannot run. The rows that can wait behind "All actions…" in a full menu are Show in columns, Copy link, Its metadata and
 * Compare.
 */
export function fileMenu(ask: FileAsk, place: FilePlace, env: FileEnv): FileMenu {
  const { path } = ask;
  const b = builder(ask, place, env);
  const scratch = env.scratch(path);
  const file = !ask.folder && !ask.entry && !scratch;
  // What would read the file: a file kept online would be fetched for it.
  const readable = file && !ask.online;
  const front = env.front();

  // Do.
  if (place !== 'link') doRow(b, ask, place, env);
  ownRows(b, ask.own, 'do');

  // Elsewhere.
  // A scratch document's tab opens beside as any tab does; an entry is held only where it is.
  if (!ask.folder && !ask.entry && !ask.online) b.add({ title: env.twoPanes() ? 'Show in the other pane' : 'Open beside', run: () => env.openBeside(path), group: 'elsewhere', key: 'file.open-beside', bind: 'O' });
  if (place === 'tab' && ask.keep) b.add({ title: 'Keep as a tab', run: ask.keep, group: 'elsewhere', key: 'file.keep' });
  if (place !== 'column') b.command(FILE_COMMANDS.showInColumns, 'elsewhere', { wait: true });
  b.command(FILE_COMMANDS.openInSystem, 'elsewhere');
  // On a link, only what acts on the file where it is: Read as and Export would open it first, which Go does.
  if (readable && place !== 'link') b.add({ title: 'Read as…', run: () => env.readAs(path), group: 'elsewhere', key: 'file.read-as', bind: 'r' });
  ownRows(b, ask.own, 'elsewhere');

  // Copy. A link's own Copy address is the link the document writes: Copy link would repeat it.
  b.command(FILE_COMMANDS.copyPath, 'copy', { bind: 'c' });
  if (place !== 'link' && !ask.entry) b.command(FILE_COMMANDS.copyLink, 'copy', { wait: true });
  if (readable && place !== 'link') b.add({ title: 'Export…', run: () => env.exportFile(path), group: 'copy', key: 'file.export', bind: 'e' });
  ownRows(b, ask.own, 'copy');

  // Find.
  if (place !== 'places' && file) b.add({ title: 'Show in Places', run: () => env.showInPlaces(path), group: 'find', key: 'file.show-in-places' });
  b.command(FILE_COMMANDS.reveal, 'find');
  if (readable && front !== null && front !== path && env.canCompare(path, front)) {
    b.add({ title: `Compare with ${fileHead(front)}`, run: () => env.compare(path, front), group: 'find', key: 'file.compare', bind: '~', wait: true });
  }
  if (ask.entry || (!ask.folder && !scratch && !ask.online)) b.add({ title: 'Its metadata', run: () => env.metadata(path), group: 'find', key: 'file.metadata', bind: 'i', wait: true });
  ownRows(b, ask.own, 'find');

  // Change: what writes. The writing verbs of the disk (rename, move to trash) come here once they are built.
  if (file) b.add({ title: env.isPinned(path) ? 'Unpin' : 'Pin', run: () => env.togglePin(path), group: 'change', key: 'file.pin', bind: 'm' });
  const unsaved = file ? env.unsaved(path) : null;
  if (unsaved) {
    b.add({ title: 'Save', run: () => unsaved.save(), group: 'change', key: 'file.save' });
    b.add({ title: 'Read changes', run: () => unsaved.read(), group: 'change', key: 'file.read-changes', detail: 'the patch, beside' });
    b.add({ title: 'Discard changes', run: () => unsaved.discard(), group: 'change', key: 'file.discard' });
  }
  ownRows(b, ask.own, 'change');

  // This view: the surface's own arrangement.
  if (place === 'places' && ask.takeOff) b.add({ title: 'Take off the list', run: ask.takeOff, group: 'view', key: 'file.take-off', bind: 'd' });
  const close = place === 'tab' ? ask.close : undefined;
  if (close) {
    b.add({ title: 'Close', run: () => close.close(), group: 'view', key: 'file.close', ...(close.closeChord === undefined ? {} : { chord: close.closeChord }) });
    if (close.others) b.add({ title: 'Close others', run: () => close.others?.(), group: 'view', key: 'file.close-others' });
    if (close.right) b.add({ title: 'Close to the right', run: () => close.right?.(), group: 'view', key: 'file.close-right' });
    if (close.reopen) b.add({ title: 'Reopen the closed tab', run: () => close.reopen?.(), group: 'view', key: 'file.reopen', ...(close.reopenChord === undefined ? {} : { chord: close.reopenChord }) });
  }
  ownRows(b, ask.own, 'view');

  return { label: fileHead(path, ask.folder), rows: b.rows };
}

/** What ticked rows can do that one file's row does not: untick them, each the surface's own. */
export interface TickedAsk {
  readonly paths: readonly string[];
  readonly own?: readonly FileRow[];
}

/**
 * The menu of ticked rows (Places' Space): it acts on all of them and says so in its head (`3 files`), and keeps only the
 * verbs that make sense for many: Open all, Compare them (exactly two), Copy paths, Unpin (when one of them is pinned).
 */
export function tickedMenu(ask: TickedAsk, place: FilePlace, env: FileEnv): FileMenu {
  const { paths } = ask;
  const b = builder({ path: paths[0] ?? '' }, place, env);
  b.add({
    title: 'Open all',
    group: 'do',
    key: 'file.open-all',
    bind: 'o',
    run: () => void (async () => {
      // One at a time: opens started together are asked past by the next (newest wins), so only the last would land.
      // The last opened has the focus: the first, so the reader lands where the list starts. A file the reader asks
      // for meanwhile wins, whenever it is asked for: the run (`OpenRun`) stops there and takes nothing more. Each settles
      // only once the question it puts up over unsaved changes is answered (`OpenOptions.run`), and Dismiss stops the run.
      const all = openRun();
      for (const p of paths.slice(1)) {
        await env.open(p, { stay: true, run: all });
        if (all.stopped) return;
      }
      if (paths[0] !== undefined) await env.open(paths[0], { run: all });
    })(),
  });
  ownRows(b, ask.own, 'do');
  b.add({ title: 'Copy paths', run: () => env.copy(paths.join('\n'), `Copied ${paths.length} paths`), group: 'copy', key: 'file.copy-paths', bind: 'c' });
  if (paths.length === 2 && env.canCompare(paths[0]!, paths[1]!)) b.add({ title: 'Compare them', run: () => env.compare(paths[0]!, paths[1]!), group: 'find', key: 'file.compare-them', bind: '~' });
  const pinned = paths.filter((p) => env.isPinned(p));
  if (pinned.length > 0) b.add({ title: 'Unpin', run: () => pinned.forEach((p) => env.togglePin(p)), group: 'change', key: 'file.unpin-all', bind: 'm' });
  return { label: `${paths.length} files`, rows: b.rows };
}
