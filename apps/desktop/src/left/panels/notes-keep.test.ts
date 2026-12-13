import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { followLines } from '../../notes/anchor.ts';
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

test('refindNote: twins with one text and key are told apart by their order, through the real follow pass', () => {
  const before = ['# A', '---', 'x', 'y', '---'];
  const first = { ...note(1, '---', 'check'), l1: 2 };
  const second = { ...note(4, '---', 'check'), l1: 5 };
  const prev = [first, second];
  const after = ['# A', 'p', 'q', 'r', '---', 'x', 'y', '---'];
  const moved = followLines(prev, before, after);
  assert.deepEqual(moved.map((n) => n.l0), [4, 7]);
  assert.equal(refindNote(moved, second, prev), moved[1], 'the second twin, not the one now nearest its old line');
  assert.equal(refindNote(moved, first, prev), moved[0]);
});

test('refindNote: the key and the text both count; a note whose own line was edited is found by its index', () => {
  const held = note(3, 'b', 'on b');
  assert.equal(refindNote([note(1, 'a', 'on a'), note(3, 'c', 'on b')], held), undefined, 'same text, other key');
  assert.equal(refindNote([note(1, 'a', 'on a'), note(3, 'b', 'other')], held), undefined, 'same key, other text');
  const prev = [note(1, 'a', 'on a'), held];
  const edited = [note(1, 'a', 'on a'), note(3, 'b edited', 'on b')];
  assert.equal(refindNote(edited, held, prev), edited[1], 'its line edited in place: a new key, the same place in the list');
});

test('refindPiece: a reordered tray finds the piece again; a dropped one is gone', () => {
  const a = piece(1, 'a');
  const b = piece(2, 'b');
  assert.equal(refindPiece([b, a], a, 0), 1, 'moved down');
  assert.equal(refindPiece([b, { ...a, note: 'noted elsewhere' }], a, 0), 1, 'its note changed meanwhile');
  assert.equal(refindPiece([b], a, 0), -1, 'dropped');
  assert.equal(refindPiece([{ ...a, text: 'other' }], a, 0), -1, 'same lines, other text');
});

test('refindNote: a twin removed elsewhere is not mistaken for the held note; an earlier twin removed does not lose it', () => {
  const a = note(1, '---', 'check');
  const b = note(4, '---', 'check');
  assert.equal(refindNote([b], a, [a, b]), undefined, 'the held note was removed: the other twin is not it');
  const x = note(1, '---', 'check');
  const held = note(4, '---', 'check');
  const moved = note(7, '---', 'check'); // the follow pass made a new object for it, and the earlier twin was removed
  assert.equal(refindNote([moved], held, [x, held]), moved, 'the earlier twin removed: the held note is found');
});
