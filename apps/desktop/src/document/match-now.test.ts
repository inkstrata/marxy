import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { matchNow } from './match-now.ts';
import type { DocumentSnapshot } from './store.ts';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const open = (disk: string, buffer: string): DocumentSnapshot => ({ path: '/w/a.md', dirty: disk !== buffer, disk: bytes(disk), buffer: { bytes: bytes(buffer) } }) as unknown as DocumentSnapshot;

test('a match goes by its byte on the disk where nothing is unsaved, and is carried through what is', () => {
  const disk = 'One.\nA red\tkite.\n';
  assert.equal(matchNow(undefined, 7, 'red kite'), 7);
  assert.equal(matchNow(open(disk, disk), 7, 'red kite'), 7);
  assert.equal(matchNow(open(disk, `Zero.\n${disk}`), 7, 'red kite'), 13, 'the Line shows the tab as a space');
  assert.equal(matchNow(open(disk, 'One.\nA blue kite.\n'), 7, 'red kite'), null, 'rewritten');
});

test('a match the open document never read off the disk is not found, whatever stands at its byte', () => {
  assert.equal(matchNow(open('One.\nTwo.\n', 'Zero.\nOne.\nTwo.\n'), 5, 'red kite'), null);
  assert.equal(matchNow(open('One.\nTwo.\n', 'Zero.\nOne.\nTwo.\n'), 5, ''), null);
});
