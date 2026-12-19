// Show in columns: the column page from anywhere. From an open file it lists the file's folder with the cursor on the file;
// from a page that is no file on disk, This computer. A column tab already open is replaced, so there is one at a time.
import { appPageName, filesPageOf, isAppPage } from '../document/page-address.ts';
import { isArchiveEntry } from '../document/entries.ts';
import { isUntitled } from '../document/untitled.ts';
import { basename, dirname } from '@marxy/core/src/index-model/paths.ts';
import type { AppHandle } from '../app-types.ts';
import { appHandle } from './app-handle.ts';
import type { Command } from './registry.ts';

/** Whether `path` is the column page's address. */
export const isColumnsPage = (path: string | null | undefined): boolean => isAppPage(path) && appPageName(path!) === 'files';

/** The column page's address for what the focused pane shows: the file's folder with the file picked, or This computer. */
export function columnsAddressFor(path: string | null): string {
  if (path === null || isAppPage(path) || isUntitled(path) || isArchiveEntry(path)) return filesPageOf(null);
  return filesPageOf(dirname(path), basename(path));
}

/** Opens the columns for `path` (by default the focused pane's file), in place of any column tab already open. */
export async function showInColumns(handle: AppHandle, path: string | null = handle.currentPath()): Promise<void> {
  const address = columnsAddressFor(path);
  const tabs = handle.frame().tabs;
  const open = tabs.model.tabs.filter((t) => isColumnsPage(t.path));
  await handle.open(address);
  for (const t of open) if (t.path !== address) await tabs.close(t.id);
}

export function columnsCommands(): readonly Command[] {
  return [
    {
      id: 'view.show-in-columns',
      title: 'Show in columns',
      key: 'Mod+Shift+O',
      group: 'view',
      // The column page is already showing: the command has nothing to bring up.
      when: () => !isColumnsPage(appHandle()?.currentPath()),
      run: async (ctx) => {
        ctx.closePalette();
        const handle = appHandle();
        if (handle) await showInColumns(handle);
      },
    },
    {
      id: 'view.go-to-folder',
      title: 'Go to folder',
      key: 'Mod+Shift+G',
      group: 'view',
      // Only where there is a path to type into: the column page's head.
      when: () => isColumnsPage(appHandle()?.currentPath()),
      run: async (ctx) => {
        ctx.closePalette();
        const pane = appHandle()?.panes().focused;
        pane?.content.viewer()?.goTo?.();
      },
    },
  ];
}
