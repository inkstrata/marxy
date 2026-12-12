import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearTray, collect, collectMany, dropPiece, movePiece, noteHeld, onTray, trayPieces } from './tray.ts';
import type { Piece } from './markdown.ts';
import { cpuNow } from '../testing/cpu-clock.ts';

const piece = (i: number) => ({ path: '/r/a.md', first: i, last: i, text: `line ${i}`, note: '' });

test('collectMany appends every piece once and tells the listeners once', () => {
  clearTray();
  collect(piece(0));
  let told = 0;
  const off = onTray(() => told++);
  const many = Array.from({ length: 50_000 }, (_, i) => piece(i + 1));
  const t0 = cpuNow();
  const n = collectMany(many);
  const ms = cpuNow() - t0;
  off();
  assert.equal(n, 50_001);
  assert.equal(trayPieces().length, 50_001);
  assert.equal(trayPieces()[50_000]!.first, 50_000);
  assert.equal(told, 1);
  assert.ok(ms < 100, `${ms} ms`);
  clearTray();
});

test('collectMany of nothing tells no one', () => {
  clearTray();
  let told = 0;
  const off = onTray(() => told++);
  assert.equal(collectMany([]), 0);
  off();
  assert.equal(told, 0);
});

const twin = (note: string) => ({ path: '/r/a.md', first: 3, last: 3, text: 'same', note });

test('a note typed for a piece lands on that piece when its twin is dropped, when twins swap, and nowhere when it is gone', () => {
  // Dropping the focused twin: the other twin keeps its note.
  clearTray();
  const a = twin('orig');
  const b = twin('');
  collectMany([a, b]);
  const [pa, pb] = trayPieces() as [Piece, Piece];
  dropPiece(1);
  assert.equal(noteHeld(pb, 'typed'), null);
  assert.equal(trayPieces()[0]!.note, 'orig');
  assert.equal(trayPieces()[0], pa);
  // Twins swapped: the typing goes to the piece it was typed for.
  clearTray();
  collectMany([twin('orig'), twin('')]);
  const [qa, qb] = trayPieces() as [Piece, Piece];
  movePiece(0, 1);
  const kept = noteHeld(qb, 'typed');
  assert.deepEqual(trayPieces().map((p) => p.note), ['typed', 'orig']);
  assert.equal(trayPieces()[0], kept);
  assert.equal(trayPieces()[1], qa);
  // A piece with no twin, removed: nothing is written on whatever now sits at its place.
  clearTray();
  collectMany([piece(0), piece(1), piece(2)]);
  const gone = trayPieces()[1]!;
  dropPiece(1);
  assert.equal(noteHeld(gone, 'typed'), null);
  assert.deepEqual(trayPieces().map((p) => p.note), ['', '']);
  clearTray();
});
