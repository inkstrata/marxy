// What the explorer does with the folder it is in, as a kit is given it: add it as a place, find in it, compare a file with the
// one beside. Each goes through the app's own owner of the act (collection.toml's add, the Search panel, Compare), so the
// page holds no copy of their rules and reaches no pane.
import type { AppHandle } from '../app-types.ts';
import { addRoot } from '../commands/collection.ts';
import { compareTwoFiles } from '../commands/compare.ts';
import { appPageName, appPageSubject, isAppPage } from '../document/page-address.ts';
import { notify } from '../notices/index.ts';
import { basename } from '@marxy/core/src/index-model/paths.ts';

export interface KitFolder {
  /** Adds `folder` to collection.toml as a place; the same add as Places' own, with its refusals (a whole disk, Marxy's own folders), said to the reader. */
  addPlace(folder: string): Promise<void>;
  /** Finds in `folder`: the Search panel scoped to it. Search reads places only, so a folder outside one is said so and nothing is opened. */
  findIn(folder: string): void;
  /** Compares `file` with the file in the pane beside (or the one glanced at there); says so when there is none. */
  compareBeside(file: string): Promise<void>;
}

export const KIT_FOLDER_KEYS = ['addPlace', 'findIn', 'compareBeside'] as const satisfies readonly (keyof KitFolder)[];

/** The file the pane beside shows: its document, or the file a glance there looks at; null for any other page or nothing. */
function besideFile(handle: AppHandle): string | null {
  const panes = handle.panes();
  const other = panes.panes.find((p) => p !== panes.focused);
  const path = other?.path() ?? null;
  if (path === null) return null;
  if (!isAppPage(path)) return path;
  return appPageName(path) === 'glance' ? appPageSubject(path) : null;
}

export function folderOf(handle: AppHandle, inPlace: (folder: string) => boolean): KitFolder {
  return Object.freeze({
    addPlace: (folder: string) => addRoot(folder),
    findIn(folder: string) {
      if (!inPlace(folder)) {
        notify({ kind: 'info', fades: true, text: `Find searches the places, and ${basename(folder) || folder} is not in one · + adds it` });
        return;
      }
      handle.frame().left.show('search', { scope: 'dir', dir: folder });
    },
    async compareBeside(file: string) {
      const beside = besideFile(handle);
      if (beside === null) {
        notify({ kind: 'info', fades: true, text: 'Open a file beside to compare this one with' });
        return;
      }
      if (beside === file) {
        notify({ kind: 'info', fades: true, text: 'That is the file beside: pick another to compare' });
        return;
      }
      await compareTwoFiles(file, beside);
    },
  });
}
