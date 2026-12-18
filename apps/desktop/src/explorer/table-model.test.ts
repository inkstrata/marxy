// The table's model: the order each header gives, folders first, a missing value last, and the cells' words.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BrowseEntry, BrowseListing } from '@marxy/shell-api';
import { listingRows } from './model.ts';
import { changedCell, DEFAULT_SORT, keepView, kindCell, nextSort, sizeCell, sortRows, viewOf } from './table-model.ts';

const e = (name: string, o: Partial<BrowseEntry> = {}): BrowseEntry => ({ path: `/d/${name}`, name, isDir: false, size: 10, mtimeMs: 1_700_000_000_000, ...o });
const rowsOf = (entries: BrowseEntry[]) => listingRows({ entries, total: entries.length } as BrowseListing, true);
const names = (rows: readonly { name: string }[]) => rows.map((r) => r.name);

const sample = rowsOf([
  e('b.md', { size: 300, mtimeMs: 3_000_000_000_000 }),
  e('A.md', { size: 5, mtimeMs: 1_000_000_000_000 }),
  e('a.md', { size: 5, mtimeMs: 2_000_000_000_000 }),
  e('z.bin', { size: 900, mtimeMs: 0 }),
  e('img10.png', { size: Number.NaN }),
  e('img2.png', { size: 70 }),
  e('Docs', { isDir: true, size: 0 }),
  e('apps', { isDir: true, size: 0, mtimeMs: 5_000_000_000_000 }),
  e('locked', { noAccess: true, size: 0, mtimeMs: 0 }),
]);

test('name order is the explorer’s folder order, and turned round it keeps folders first', () => {
  assert.deepEqual(names(sample), ['apps', 'Docs', 'A.md', 'a.md', 'b.md', 'img2.png', 'img10.png', 'locked', 'z.bin']);
  assert.equal(sortRows(sample, DEFAULT_SORT), sample);
  const desc = names(sortRows(sample, { key: 'name', desc: true }));
  assert.deepEqual(desc, ['Docs', 'apps', 'z.bin', 'locked', 'img10.png', 'img2.png', 'b.md', 'a.md', 'A.md']);
});

test('size sorts files by bytes; a size that is not real comes last in either direction', () => {
  assert.deepEqual(names(sortRows(sample, { key: 'size', desc: false })), ['apps', 'Docs', 'A.md', 'a.md', 'img2.png', 'b.md', 'z.bin', 'img10.png', 'locked']);
  assert.deepEqual(names(sortRows(sample, { key: 'size', desc: true })), ['apps', 'Docs', 'z.bin', 'b.md', 'img2.png', 'A.md', 'a.md', 'img10.png', 'locked']);
});

test('changed sorts by date; no date comes last; ties keep folder order', () => {
  assert.deepEqual(names(sortRows(sample, { key: 'changed', desc: false })), ['Docs', 'apps', 'A.md', 'img2.png', 'img10.png', 'a.md', 'b.md', 'locked', 'z.bin']);
  assert.deepEqual(names(sortRows(sample, { key: 'changed', desc: true })), ['apps', 'Docs', 'b.md', 'a.md', 'img2.png', 'img10.png', 'A.md', 'locked', 'z.bin']);
});

test('kind sorts by its words, folders first, and a name the system would not describe comes last', () => {
  const k = names(sortRows(sample, { key: 'kind', desc: false }));
  assert.deepEqual(k.slice(0, 2), ['apps', 'Docs']);
  assert.equal(k.at(-1), 'locked');
  assert.equal(names(sortRows(sample, { key: 'kind', desc: true })).at(-1), 'locked');
});

test('a header starts at its natural end and the same header turns the order round', () => {
  assert.deepEqual(nextSort(DEFAULT_SORT, 'size'), { key: 'size', desc: true });
  assert.deepEqual(nextSort({ key: 'size', desc: true }, 'size'), { key: 'size', desc: false });
  assert.deepEqual(nextSort(DEFAULT_SORT, 'kind'), { key: 'kind', desc: false });
  assert.deepEqual(nextSort(DEFAULT_SORT, 'name'), { key: 'name', desc: true });
});

test('a size or date the listing did not give is a dash, not a 0', () => {
  const [locked, nan, zero] = [sample.find((r) => r.name === 'locked')!, sample.find((r) => r.name === 'img10.png')!, sample.find((r) => r.name === 'z.bin')!];
  assert.deepEqual([sizeCell(locked), changedCell(locked), kindCell(locked)], ['\u2014', '\u2014', '\u2014']);
  assert.equal(sizeCell(nan), '\u2014');
  assert.equal(changedCell(zero), '\u2014');
  assert.equal(sizeCell(sample.find((r) => r.name === 'Docs')!), '\u2014');
  assert.match(sizeCell(zero), /900 bytes/);
});

test('the view a page was left in is found again by its address, and only a few are kept', () => {
  keepView('/a', { table: true, sort: { key: 'size', desc: true } });
  assert.equal(viewOf('/a')?.sort.key, 'size');
  for (let i = 0; i < 40; i++) keepView(`/f${i}`, { table: true, sort: DEFAULT_SORT });
  assert.equal(viewOf('/a'), undefined);
  assert.equal(viewOf('/f39')?.table, true);
});
