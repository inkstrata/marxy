// What each kit applies to: every row has its check, and the checks give one reason and one line for a tab.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lineFor, NOTHING, reasonOf, type Focus } from './applies.ts';
import { KITS } from './registry.ts';
import type { KitDef } from './types.ts';

const rows: readonly KitDef[] = KITS;
const by = (id: string): KitDef => rows.find((k) => k.id === id)!;
const file: Focus = { ...NOTHING, path: '/r/a.md', text: true };

test('every kit says what it acts on, and none refuses a saved text file', () => {
  for (const k of rows) {
    assert.ok(k.applies.acts.length > 0, `${k.id} says what it acts on`);
    assert.equal(reasonOf(k, file), null, `${k.id} acts on a saved text file`);
  }
});

test('with nothing open, the kits about a file refuse and the others act', () => {
  const refused = rows.filter((k) => reasonOf(k, NOTHING) !== null).map((k) => k.id);
  assert.deepEqual(refused, ['metadata', 'outline', 'links', 'transforms', 'versions']);
  assert.equal(lineFor(by('outline'), NOTHING), 'Nothing is open. Outline acts on a file with headings, columns, keys or pages.');
});

test('a page, a picture, bytes, an entry and an unsaved document each get their own reason', () => {
  assert.equal(reasonOf(by('metadata'), { ...file, page: true }), 'This is a page of Marxy, not a file');
  assert.equal(reasonOf(by('outline'), { ...file, text: false, viewer: 'image' }), 'This is an image');
  assert.equal(reasonOf(by('outline'), { ...file, text: false, viewer: 'card' }), 'Marxy has no reading for this file');
  assert.match(reasonOf(by('transforms'), { ...file, inside: true })!, /^This file is inside another/);
  assert.equal(reasonOf(by('versions'), { ...file, unsaved: true }), 'This file has not been saved yet');
  assert.equal(reasonOf(by('links'), { ...file, text: false, links: false, viewer: 'font' }), 'This kind of file is not read for links');
});
