// The app's calls for the file menu and the file commands (`FileEnv`): what they may ask of the window (the file in
// front, the panes, the pins, a file's unsaved changes) and what they do (open, copy, hand to the system). Made from the
// app handle by whoever already holds it (a panel, the tab row, the head, the composition root), so the menu itself
// reaches for nothing.
import { basename } from '@marxy/core/src/index-model/paths.ts';
import type { AppHandle } from '../app-types.ts';
import { palette } from '../commands/app-handle.ts';
import { compareTwoFiles } from '../commands/compare.ts';
import { showInColumns } from '../commands/columns.ts';
import { writeCopy } from '../commands/copy-write.ts';
import { discardAll, openChangesPage } from '../changes/page.ts';
import { heldEntry, isArchiveEntry } from '../document/entries.ts';
import { filesPageOf, isAppPage } from '../document/page-address.ts';
import { isUntitled } from '../document/untitled.ts';
import { canRun, runCommand } from '../frame/branches/run.ts';
import { saveHeld, unseenHeld } from '../left/held.ts';
import { notify } from '../notices/index.ts';
import { proposalOn } from '../proposals/state.ts';
import { buildAppContext } from '../selection/bind.ts';
import { isProgram } from '../viewers/file.ts';
import { handOver, osOf, type FileEnv } from './commands.ts';

/** A tab that is no file: a scratch document or a page of the app's own. */
const scratch = (path: string): boolean => isUntitled(path) || isAppPage(path);

export function fileEnvOf(handle: AppHandle): FileEnv {
  const front = (): string | null => {
    const path = handle.currentPath();
    return path === null || scratch(path) || isArchiveEntry(path) ? null : path;
  };
  /** Opens `path` in front first, when it is not already, then does `then` there. */
  const there = async (path: string, then: () => void | Promise<unknown>): Promise<void> => {
    if (handle.currentPath() !== path) await handle.open(path);
    await then();
  };
  const left = (): ReturnType<AppHandle['frame']>['left'] | null => (typeof handle.frame === 'function' ? handle.frame()?.left ?? null : null);
  return {
    os: osOf(typeof navigator === 'undefined' ? '' : navigator.platform),
    front,
    twoPanes: () => handle.panes().panes.length > 1,
    canHandOver: () => typeof handle.shell.openInSystem === 'function',
    scratch,
    isProgram,
    isPinned: (path) => palette()?.session.pinned.includes(path) ?? false,
    canCompare: (path, other) => proposalOn('compare_files') && !scratch(path) && !scratch(other) && !isArchiveEntry(path) && !isArchiveEntry(other),
    entryName: (path) => heldEntry(path)?.name ?? null,
    unsaved: (path) => {
      // As the tab row has them: the changes of a file no pane shows (a pane's own are its page's Save).
      if (handle.panes().panes.some((p) => p.path() === path)) return null;
      const store = unseenHeld(handle).find((s) => s.snapshot().path === path);
      if (!store) return null;
      return { save: () => void saveHeld(store), read: () => void openChangesPage(handle, store), discard: () => void discardAll(store) };
    },
    open: (path, o) => void handle.open(path, o?.stay ? { focus: 'stay' } : undefined),
    openBeside: (path) => void handle.open(path, { target: 'other' }),
    readAs: (path) => void there(path, () => left()?.show('metadata', { card: 'reading' }, false)),
    metadata: (path) => void there(path, () => left()?.show('metadata', undefined, false)),
    exportFile: (path) => void there(path, () => (canRun(handle, 'document.export') ? runCommand(handle, 'document.export') : undefined)),
    showInPlaces: (path) => left()?.show('places', { reveal: path }, false),
    showInColumns: (path) => void showInColumns(handle, path),
    openInColumns: (dir) => void handle.open(filesPageOf(dir)),
    searchHere: (dir) => left()?.show('search', { scope: 'dir', dir }),
    compare: (path, other) => void compareTwoFiles(path, other),
    togglePin: (path) => {
      const p = palette();
      if (!p) return;
      const was = p.session.pinned.includes(path);
      p.togglePin(path);
      notify({ kind: 'done', text: was ? `Unpinned ${basename(path)}` : `Pinned ${basename(path)}. It is at the top of Places.`, fades: true });
    },
    copy: (text, said) => void writeCopy(buildAppContext(handle), { text }, said),
    handOver: (path, how) => void handOver(handle.shell, path, how, (text, kind) => notify({ kind, text }), { program: isProgram(path), asked: true }),
  };
}
