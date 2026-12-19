// The Line's chords: how each is heard, not what it runs. The listener in view.ts, and before the Line's code has loaded the
// one in early-chords.ts, match them by `event.key` with Mod held and no Alt (test/keys-table.test.mjs reads the same list).
// Which command a chord runs is the keymap's (keys/keymap.ts), from the Line's commands' keys (line/commands.ts); what that
// command opens the Line on is `LINE_OPENS`.
import type { Keymap } from '../keys/keymap.ts';

export interface PaletteChord {
  /** Lower-case `event.key`. */
  readonly key: string;
  readonly shift: boolean;
}

export const PALETTE_CHORDS: readonly PaletteChord[] = [
  { key: 'p', shift: false },
  { key: 'k', shift: false },
  { key: 'p', shift: true },
  { key: '/', shift: false },
];

export function paletteChordFor(key: string, shift: boolean): PaletteChord | undefined {
  return PALETTE_CHORDS.find((c) => c.key === key.toLowerCase() && c.shift === shift);
}

/** The chord as the registry spells it (`Mod+Shift+P`): what the keymap is asked. */
export function lineSpec(chord: PaletteChord): string {
  return `Mod+${chord.shift ? 'Shift+' : ''}${chord.key.toUpperCase()}`;
}

/** What the Line opens on: the document list (Go), every command (`>`), the transforms (`>Transform`). */
export type LineOpens = 'documents' | 'commands' | 'transforms';

/** What each of the Line's own commands opens it on. */
export const LINE_OPENS: Readonly<Record<string, LineOpens>> = {
  'line.go': 'documents',
  'line.commands': 'commands',
  'line.transforms': 'transforms',
};

/** What `chord` opens the Line on, by the command the keymap says it runs; undefined when that is none of the Line's. */
export function lineOpens(chord: PaletteChord, keymap: Keymap): LineOpens | undefined {
  const id = keymap.runs(lineSpec(chord));
  return id === undefined ? undefined : LINE_OPENS[id];
}

/** The query the Line is summoned with for `opens` (`undefined` is the document list). */
export function lineQuery(opens: LineOpens): string | undefined {
  return opens === 'documents' ? undefined : opens === 'transforms' ? '>Transform' : '>';
}
