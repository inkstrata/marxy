// A registry command as a row of a frame menu: the window's, the tab row's, the unsaved chip's.
import type { AppHandle } from '../app-types.ts';
import type { Command } from '../commands/registry.ts';
import type { MenuGroup, VerbMenuRow } from '../selection/verb-menu.ts';

/** The row of command `id`, in the menu's words, with its chord from the app's keymap; none where it is not registered. */
export function commandRow(handle: AppHandle, id: string, title: string, group: MenuGroup): VerbMenuRow[] {
  const command = (handle.commands() as readonly Command[]).find((c) => c.id === id);
  const chord = handle.keymap().shown(id);
  return command ? [{ command, title, group, ...(chord === undefined ? {} : { chord }) }] : [];
}
