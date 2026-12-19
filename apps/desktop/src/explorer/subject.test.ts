import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { BrowseEntry } from '@marxy/shell-api';
import { listingRows } from './model.ts';
import { explorerSubject, glanceSubject } from './subject.ts';

const entry = (path: string, o: Partial<BrowseEntry> = {}): BrowseEntry => ({ path, name: path.slice(path.lastIndexOf('/') + 1), isDir: false, size: 2048, mtimeMs: 0, ...o });

test('the subject of a row is its name and the listing’s facts, nothing read', () => {
  const row = listingRows({ total: 1, entries: [entry('/notes/a.md')] }, false)[0]!;
  const s = explorerSubject(row, '/notes', ['/notes']);
  assert.equal(s.name, 'a.md');
  assert.equal(s.facts.find((f) => f.label === 'Kind')!.value, 'Markdown');
  assert.equal(s.facts.find((f) => f.label === 'Place')!.value, 'notes');
});

test('a cursor on nothing names the folder the column lists, or This computer', () => {
  assert.deepEqual(explorerSubject(undefined, '/notes/work', []).facts, [{ label: 'Where', value: '/notes/work' }]);
  assert.equal(explorerSubject(undefined, '/notes/work', []).name, 'work');
  assert.equal(explorerSubject(undefined, null, []).name, 'This computer');
});

test('the glance’s subject is the file’s name with the facts it was given', () => {
  const s = glanceSubject('/a/b.txt', [{ label: 'Shown', value: 'the whole file' }], 'note');
  assert.equal(s.name, 'b.txt');
  assert.equal(s.facts[0]!.value, 'the whole file');
});
