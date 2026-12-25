// The menu key and Shift+F10: the menu of what has the focus, asked of its surface by the right-click's owner (menu/context.ts).
import { appHandle } from './app-handle.ts';
import { dialogOver } from '../keys/owner.ts';
import type { Command } from './registry.ts';

export function menuCommands(): readonly Command[] {
  return [
    {
      id: 'menu.open',
      title: 'Open the menu of what has the focus',
      key: 'ContextMenu',
      keys: ['Shift+F10'],
      group: 'app',
      // A key's command, with nothing to do from the Line: the Line has the focus there.
      listed: false,
      // Over an open dialog the keys are the dialog's: no menu opens under it.
      when: () => typeof document === 'undefined' || dialogOver() === null,
      run: async () => {
        appHandle()?.contextMenus().openAtFocus();
      },
    },
  ];
}
