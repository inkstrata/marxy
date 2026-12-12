import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { refindNote, refindPiece } from './notes-keep.ts';
import type { Note } from '../../notes/anchor.ts';
import type { Piece } from '../../tray/markdown.ts';

const note = (l0: number, key: string, text: string): Note => ({ l0, l1: l0 + 1, key, text });
const piece = (first: number, text: string, n = ''): Piece => ({ path: '/r/a.md', first, last: first, text, note: n });

test('refindNote: a note that moved with its lines is found again, the very one first', () => {
  const held = note(3, 'b', 'on b');
  assert.equal(refindNote([note(1, 'a', 'on a'), held], held), held);
  const moved = note(6, 'b', 'on b'); // the follow pass made a new object on another line
  assert.equal(refindNote([note(1, 'a', 'on a'), moved], held), moved);
  assert.equal(refindNote([note(1, 'a', 'on a')], held), undefined, 'gone');
});

test('refindNote: twins with one text are told apart by the nearest line', () => {
  const held = note(4, 'x', 'same');
  const near = note(5, 'x', 'same');
  assert.equal(refindNote([note(0, 'x', 'same'), near], held), near);
});

test('refindPiece: a reordered tray finds the piece again; a dropped one is gone', () => {
  const a = piece(1, 'a');
  const b = piece(2, 'b');
  assert.equal(refindPiece([b, a], a, 0), 1, 'moved down');
  assert.equal(refindPiece([b, { ...a, note: 'noted elsewhere' }], a, 0), 1, 'its note changed meanwhile');
  assert.equal(refindPiece([b], a, 0), -1, 'dropped');
});
