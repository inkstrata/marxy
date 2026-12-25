// The palette's summoning chords, heard before its code has loaded. The palette is its own chunk, read
// after first text, so for a moment `Mod+P`, `Mod+K`, `Mod+Shift+P` and `Mod+/` have no listener. This one is
// installed at launch, takes the press the way the palette would (so the browser or the editor never sees it),
// remembers each one, and hands them over when the palette mounts. Nothing here loads the palette.
import { lineOpens, lineQuery, paletteChordFor, type PaletteChord } from './chords.ts';
import type { Keymap } from '../keys/keymap.ts';
import { mayAct } from '../keys/event.ts';
import { dialogOver } from '../keys/owner.ts';
import { isMac } from '../platform.ts';

export interface HeldChords {
  /** Stops listening. Returns every chord pressed meanwhile, in order (none: empty). */
  release(): readonly PaletteChord[];
}

export function holdPaletteChords(): HeldChords {
  let held: PaletteChord[] = [];
  const onKey = (event: KeyboardEvent): void => {
    const mac = isMac();
    if (!(mac ? event.metaKey : event.ctrlKey) || event.altKey) return;
    const chord = paletteChordFor(event.key, event.shiftKey);
    if (!chord) return;
    event.preventDefault();
    if (chord.key === '/') event.stopPropagation();
    // A held chord is one press, as the live listener counts it.
    if (mayAct(event, { modifiers: true })) held.push(chord);
  };
  if (typeof window === 'undefined') return { release: () => [] };
  window.addEventListener('keydown', onKey, true);
  return {
    release() {
      window.removeEventListener('keydown', onKey, true);
      const chords = held;
      held = [];
      return chords;
    },
  };
}

/** True when something other than the palette holds the screen: an open dialog or a modal (a sheet, the settings) that opened while the palette's chunk was on its way. */
export function modalOpenOutsidePalette(doc: Document = document): boolean {
  const over = dialogOver(doc);
  return over !== null && over !== 'line';
}

/**
 * What the chords held before the palette mounted come to: each press does what it would have done with the
 * palette there, so a second `Mod+K` leaves it open and two `Mod+Shift+P` open it and shut it again. `null` is nothing open; otherwise the query it
 * stands open on (`undefined` is the document list). With a dialog or modal up, nothing is replayed. What each chord opens is
 * the command `keymap` says it runs.
 */
export function replayedOpening(chords: readonly PaletteChord[], modalOpen: boolean, keymap: Keymap): { query: string | undefined } | null {
  if (modalOpen) return null;
  type Open = { query: string | undefined };
  let state = null as Open | null;
  for (const chord of chords) {
    const opens = lineOpens(chord, keymap);
    if (opens === undefined) continue;
    const query = lineQuery(opens);
    // The same rule as the live listener: a documents chord on an open palette leaves it as it is (the text is selected);
    // a commands chord closes it only when already open on its query.
    if (state !== null && opens === 'documents') continue;
    state = state !== null && state.query === query ? null : { query };
  }
  return state;
}
