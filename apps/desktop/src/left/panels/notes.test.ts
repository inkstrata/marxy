import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Note } from '../../notes/anchor.ts';
import { pieceOfNote } from './notes.ts';

// The shown document holds the bytes: a note by address must still not be read from them as lines.
const ctx = { doc: () => ({ path: '/r/a.xlsx', store: { snapshot: () => ({ buffer: { bytes: new TextEncoder().encode('x\ny\n') } }) } }) } as never;

test('a note on a cell is collected by its address, not as an empty piece from line 1', () => {
  const cell: Note = { l0: 0, l1: 0, key: '', text: 'Odd total', address: '#Summary!F5' };
  const p = pieceOfNote(ctx, '/r/a.xlsx', cell);
  assert.equal(p.address, '#Summary!F5');
  assert.equal(p.path, '/r/a.xlsx');
});

test('a note on lines still collects its whole lines', () => {
  const p = pieceOfNote(ctx, '/r/a.xlsx', { l0: 1, l1: 2, key: 'y', text: 't' });
  assert.equal(p.text.trim(), 'y');
  assert.equal(p.address, undefined);
});
