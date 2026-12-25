// The chords held before the palette mounts, and what they come to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_CHORDS } from './chords.ts';
import { modalOpenOutsidePalette, replayedOpening as replayed } from './early-chords.ts';
import { keymapOf } from '../keys/keymap.ts';
import { lineCommands } from '../line/commands.ts';

const [p, k, shiftP, slash] = PALETTE_CHORDS;
// What each chord opens is the command the keymap says it runs: the Line's own.
const keymap = keymapOf(lineCommands());
const replayedOpening = (chords: Parameters<typeof replayed>[0], modalOpen: boolean) => replayed(chords, modalOpen, keymap);

// No DOM library runs under node --test, so the document is a stub: elements carry a tag and attributes (an open dialog
// has `open`, a closed one does not, as the browser sets it), and querySelectorAll matches the compound selectors the
// guard uses (tag, #id, [attr], [attr="v"], :not(...)) against them.
type Stub = { tag: string; attrs: Record<string, string> };
function matchCompound(el: Stub, compound: string): boolean {
  const parts = compound.match(/[a-z]+|#[\w-]+|\[[^\]]+\]|:not\([^)]*\)/g) ?? [];
  return parts.length > 0 && parts.every((part) => {
    if (part.startsWith(':not(')) return !matchCompound(el, part.slice(5, -1));
    if (part.startsWith('#')) return el.attrs.id === part.slice(1);
    if (part.startsWith('[')) {
      const [name, value] = part.slice(1, -1).split('=') as [string, string | undefined];
      return value === undefined ? name in el.attrs : el.attrs[name] === value.replace(/"/g, '');
    }
    return el.tag === part;
  });
}
function stubDocument(elements: Stub[]): Document {
  return {
    querySelectorAll: (selector: string) =>
      elements.filter((el) => selector.split(',').some((compound) => matchCompound(el, compound.trim()))).map((el) => ({ tagName: el.tag.toUpperCase(), id: el.attrs.id ?? '' })),
  } as unknown as Document;
}

test('no chord replays nothing; one opens what it opens', () => {
  assert.equal(replayedOpening([], false), null);
  assert.deepEqual(replayedOpening([k!], false), { query: undefined });
  assert.deepEqual(replayedOpening([shiftP!], false), { query: '>' });
  assert.deepEqual(replayedOpening([slash!], false), { query: '>Transform' });
});

test('presses act as they would with the palette there: a second documents chord keeps it open', () => {
  assert.deepEqual(replayedOpening([k!, k!], false), { query: undefined });
  assert.deepEqual(replayedOpening([k!, k!, k!], false), { query: undefined });
  assert.deepEqual(replayedOpening([p!, k!], false), { query: undefined }, 'Mod+P then Mod+K are both the document list');
  assert.equal(replayedOpening([shiftP!, shiftP!], false), null);
  assert.deepEqual(replayedOpening([shiftP!, slash!], false), { query: '>Transform' }, 'a different commands chord re-opens on its own query');
  assert.deepEqual(replayedOpening([k!, shiftP!], false), { query: '>' }, 'a commands chord on the open document list switches to commands');
});

test('a dialog or modal open at mount time cancels the replay', () => {
  assert.equal(replayedOpening([k!], true), null);
  assert.equal(replayedOpening([k!, k!, k!], true), null);
});

test('a closed sheet that keeps aria-modal does not stop a chord held before mount', () => {
  // replace-sheet.ts and transform/sheet.ts set aria-modal on their <dialog> and keep it after close().
  const closedSheet: Stub = { tag: 'dialog', attrs: { id: 'marxy-replace', 'aria-modal': 'true' } };
  assert.equal(modalOpenOutsidePalette(stubDocument([closedSheet])), false);
  assert.deepEqual(replayedOpening([k!], modalOpenOutsidePalette(stubDocument([closedSheet]))), { query: undefined }, 'the palette still opens');
  const openSheet: Stub = { tag: 'dialog', attrs: { id: 'marxy-replace', 'aria-modal': 'true', open: '' } };
  assert.equal(modalOpenOutsidePalette(stubDocument([openSheet])), true, 'an open sheet still holds the screen');
  const line: Stub = { tag: 'dialog', attrs: { id: 'marxy-palette', open: '' } };
  assert.equal(modalOpenOutsidePalette(stubDocument([line])), false, 'the Line itself does not');
  const exporting: Stub = { tag: 'div', attrs: { role: 'dialog', 'aria-modal': 'true' } };
  assert.equal(modalOpenOutsidePalette(stubDocument([exporting])), true, 'a modal that is no dialog element does');
});
