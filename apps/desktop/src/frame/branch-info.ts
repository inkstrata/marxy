// Chords written the platform's way.
import type { Keymap } from '../keys/keymap.ts';

export const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** A registry chord as the platform writes it: ⇧⌘E on a Mac, Ctrl+Shift+E elsewhere. */
export function chordText(spec: string): string {
  const parts = spec.split('+');
  const key = parts.pop() ?? '';
  if (MAC) {
    const sym: Record<string, string> = { Mod: '⌘', Shift: '⇧', Alt: '⌥', Ctrl: '⌃' };
    return ['Ctrl', 'Alt', 'Shift', 'Mod'].filter((m) => parts.includes(m)).map((m) => sym[m]).join('') + key.toUpperCase();
  }
  return [...parts.map((p) => (p === 'Mod' ? 'Ctrl' : p)), key.length === 1 ? key.toUpperCase() : key].join('+');
}

/** `commandChordText` in a sentence: a bare letter stays small (`w`), so it is not read as the one with Shift. */
export function commandKeyText(keymap: Keymap, id: string): string {
  const spec = keymap.shown(id);
  return spec !== undefined && spec.length === 1 ? spec : commandChordText(keymap, id);
}

/** The chord the command `id` is shown with, as `keymap` says, written the platform's way; empty when it has none. */
export function commandChordText(keymap: Keymap, id: string): string {
  const spec = keymap.shown(id);
  return spec === undefined ? '' : chordText(spec);
}
