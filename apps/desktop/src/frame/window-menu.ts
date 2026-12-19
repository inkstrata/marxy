// The window's menu: what a right-click opens where the frame has nothing of its own (the rail's empty stretch, the foot
// after its items, the window before a document is open, any spot no surface answers for). Every row is a command that
// exists, with its title cut to the menu's words and its chord from the app's keymap; a row whose command cannot run now
// is left out by the menu, never drawn grey. The right-click's owner (menu/context.ts) opens it where no surface answers.
import type { AppHandle } from '../app-types.ts';
import type { Command } from '../commands/registry.ts';
import type { ContextMenu } from '../menu/context.ts';
import { openPalette } from '../selection/bind.ts';
import { ALL_ACTIONS_TITLE, type MenuGroup, type VerbMenuRow } from '../selection/verb-menu.ts';

/** The window's rows: each command, the menu's words for it, and its group. */
const WINDOW_ROWS: readonly (readonly [id: string, title: string, group: MenuGroup])[] = [
  ['document.new', 'New', 'do'],
  ['document.open', 'Open…', 'do'],
  ['tab.reopen', 'Reopen the closed tab', 'do'],
  ['view.open-beside', 'Open beside…', 'elsewhere'],
  ['view.split-same', 'Split this document', 'elsewhere'],
  ['view.toggle-workspace', 'The page alone', 'view'],
  ['view.toggle-drawer', 'The left section', 'view'],
  ['look.pop', 'Look', 'view'],
  ['view.settings', 'Settings', 'view'],
];

/** The command the All actions row names the chord of: the Line on every command. */
const ALL_ACTIONS_ID = 'line.commands';

/** The window's rows for `handle`, All actions… last. */
export function windowRows(handle: AppHandle): VerbMenuRow[] {
  const keymap = handle.keymap();
  const byId = new Map((handle.commands() as readonly Command[]).map((c) => [c.id, c] as const));
  const rows: VerbMenuRow[] = [];
  for (const [id, title, group] of WINDOW_ROWS) {
    const command = byId.get(id);
    if (!command) continue;
    const chord = keymap.shown(id);
    rows.push({ command, title, group, ...(chord === undefined ? {} : { chord }) });
  }
  const all = keymap.shown(ALL_ACTIONS_ID);
  rows.push({ command: null, title: ALL_ACTIONS_TITLE, ...(all === undefined ? {} : { chord: all }) });
  return rows;
}

/** The window's menu: its head names the app; All actions… is the Line on its actions. */
export function windowMenu(handle: AppHandle | null): ContextMenu | null {
  if (!handle) return null;
  return { label: 'Marxy', rows: windowRows(handle), allActions: () => openPalette('>') };
}
