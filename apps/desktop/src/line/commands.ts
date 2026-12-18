// The Line's own chords, and the page keys that open it already in a scope: `@` `/` `#` `:` `!` `%` `~` `&`. Each
// page key is written bare and with Shift, since a layout types some of them with Shift and others without. `=` stays the
// look's (Text larger has it), so the row filter is `=` typed in the Line.
import { appHandle, palette } from '../commands/app-handle.ts';
import type { Command } from '../commands/registry.ts';
import { LINE_OPENS, lineQuery } from '../palette/chords.ts';

const hasFile = (): boolean => (appHandle()?.panes().focused.path() ?? null) !== null;

const opener = (id: string, mark: string, title: string, needsFile: boolean): Command => ({
  id: `line.${id}`,
  title,
  key: mark,
  keys: [`Shift+${mark}`],
  group: 'app',
  when: needsFile ? hasFile : () => true,
  run: async () => palette()?.open(mark),
});

/**
 * The Line on Go, on every command, on the transforms. Their chords are heard by the Line's own listener (palette/chords.ts),
 * which toggles as a second press asks; run by id, each opens the Line where it says. Not listed: they are how the Line is reached.
 */
const door = (id: string, title: string, key: string, keys?: readonly string[]): Command => ({
  id: `line.${id}`,
  title,
  key,
  ...(keys ? { keys } : {}),
  heardBy: 'line',
  listed: false,
  group: 'app',
  when: () => true,
  run: async () => palette()?.open(lineQuery(LINE_OPENS[`line.${id}`]!)),
});

export function lineCommands(): readonly Command[] {
  return [
    // Mod+K first: the chord the tab row's + names.
    door('go', 'The Line: a file, a heading, a command', 'Mod+K', ['Mod+P']),
    door('commands', 'The Line: every command', 'Mod+Shift+P'),
    door('transforms', 'The Line: the transforms', 'Mod+/'),
    opener('outline', '@', 'A part of this document', true),
    opener('find', '/', 'Find in this document', true),
    opener('grep', '#', 'Search every file in the workspace', false),
    opener('goto', ':', 'A line, or a range of them', true),
    opener('tx', '!', 'Change the text: sort, renumber, align, reformat', true),
    opener('lens', '%', 'A lens: only the tasks, the code, the links, your notes, odd characters', true),
    opener('pair', '~', 'Compare this file with another, or an earlier copy', true),
    opener('as', '&', 'The ways this file can be read, Bytes last', true),
  ];
}
