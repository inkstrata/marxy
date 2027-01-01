// Where an archive's bytes are: the ranked lists keep only what ranks, and say what a zip stored as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync, gunzipSync } from 'node:zlib';
import { listArchiveBytes, type ArchiveEntryLike, type ArchiveListingLike } from './archive-read.ts';
import { archiveTree } from './archive.ts';
import { archiveSizes, packsNoSmaller, keepLargest } from './archive-sizes.ts';

const demo = (p: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../../../fixtures/demo/archives/${p}`, import.meta.url)));
const inflate = async (u: Uint8Array, f: 'deflate-raw' | 'gzip'): Promise<Uint8Array> => new Uint8Array(f === 'gzip' ? gunzipSync(u) : inflateRawSync(u));
const entry = (path: string, o: Partial<ArchiveEntryLike> = {}): ArchiveEntryLike => ({
  index: 0, path, kind: 'file', size: 10, packed: null, mtime: null, encrypted: false, method: null, rawName: null, link: null,
  offset: null, crc: null, host: null, mode: null, flags: null, comment: null, ...o,
});
const sizesOf = (l: ArchiveListingLike, kindOf: (e: ArchiveEntryLike) => string) => archiveSizes(l, kindOf, archiveTree(l.entries));
const listing = (entries: ArchiveEntryLike[]) => ({ format: 'zip', entries, comment: null, truncated: null, skipped: 0, declared: null, size: 1, unpacked: null, directory: null });

test('keepLargest keeps the greatest few, largest first, however many pass', () => {
  const k = keepLargest<number>(3);
  for (const n of [5, 1, 9, 3, 9, 7, 2, 8]) k.push(n, n);
  assert.deepEqual(k.items(), [9, 9, 8]);
});

test('bytes by kind, the folders holding the most in files of their own, and the files ranked', () => {
  const entries = [
    entry('a/x.png', { size: 900, packed: 900, index: 0 }),
    entry('a/y.md', { size: 100, packed: 20, index: 1 }),
    entry('b/c/z.md', { size: 400, packed: 100, index: 2 }),
    entry('top.md', { size: 50, packed: 50, index: 3 }),
    entry('a/', { kind: 'dir', size: 0, index: 4 }),
    entry('b/unknown.bin', { size: null, index: 5 }),
  ];
  const s = sizesOf(listing(entries), (e) => (e.path.endsWith('.md') ? 'Prose' : 'No reading'));
  assert.deepEqual(s.kinds, [{ kind: 'No reading', files: 2, bytes: 900, short: true }, { kind: 'Prose', files: 3, bytes: 550, short: false }]);
  assert.deepEqual(s.folders.map((f) => [f.path, f.bytes]), [['a/', 1000], ['b/c/', 400]]);
  assert.deepEqual(s.files.map((e) => e.path), ['a/x.png', 'b/c/z.md', 'a/y.md', 'top.md']);
  assert.deepEqual(s.noSmaller, { files: 2, bytes: 950 }, 'the png and top.md packed no smaller');
});

test('a tar has no packed sizes, so nothing is said about them', () => {
  assert.equal(sizesOf(listing([entry('a.txt')]), () => 'Prose').noSmaller, null);
  assert.equal(packsNoSmaller(entry('a', { size: 0, packed: 0 })), false, 'an empty file is not stored');
});

test('past eight kinds the rest is one row', () => {
  const entries = Array.from({ length: 12 }, (_, i) => entry(`f${i}`, { size: 100 - i }));
  const s = sizesOf(listing(entries), (e) => `k${e.path}`);
  assert.equal(s.kinds.length, 9);
  assert.deepEqual(s.kinds.at(-1), { kind: 'other kinds', files: 4, bytes: 89 + 90 + 91 + 92, short: false });
});

test('the demo zip: the 20 MB log is the biggest file and the packed sizes are read', async () => {
  const l = (await listArchiveBytes(demo('tidemark-0.5.0.zip'), 'tidemark-0.5.0.zip', inflate))!;
  const s = sizesOf(l, () => 'x');
  assert.match(s.files[0]!.path, /huge\.log$/);
  assert.ok(s.files[0]!.packed !== null && s.files[0]!.packed < s.files[0]!.size! / 100, 'it packs to a sliver');
  assert.equal(s.files.length, 10);
});

test('a folder is ranked by all it holds, and a wrapper of one folder is left out', () => {
  const s = sizesOf(listing([entry('wrap/a/x.bin', { size: 500 }), entry('wrap/a/y.bin', { size: 300 }), entry('wrap/b/z.bin', { size: 200 })]), () => 'k');
  assert.deepEqual(s.folders.map((f) => [f.path, f.bytes, f.files]), [['wrap/', 1000, 3], ['wrap/a/', 800, 2], ['wrap/b/', 200, 1]], 'wrap/ splits in two, so it is listed');
  const lone = sizesOf(listing([entry('wrap/in/a.bin', { size: 5 }), entry('wrap/in/b.bin', { size: 7 })]), () => 'k');
  assert.deepEqual(lone.folders.map((f) => f.path), ['wrap/in/'], 'wrap/ holds only wrap/in/, so it is left out');
});

test('the demo tarball is ranked by what its folders hold', async () => {
  const l = (await listArchiveBytes(demo('notes-backup.tar.gz'), 'notes-backup.tar.gz', inflate))!;
  const tree = archiveTree(l.entries);
  const s = archiveSizes(l, () => 'x', tree);
  const total = l.entries.reduce((n, e) => n + (e.kind === 'file' ? (e.size ?? 0) : 0), 0);
  assert.ok(s.folders.length > 0 && s.folders.every((f) => f.bytes <= total && f.bytes > 0));
  assert.ok(s.folders.every((f, i) => i === 0 || s.folders[i - 1]!.bytes >= f.bytes), 'largest first');
});

test('a node_modules of 1,000 package folders ranks the packages, not the wrapper', () => {
  const entries: ArchiveEntryLike[] = [];
  for (let i = 0; i < 1000; i++) {
    entries.push(entry(`node_modules/pkg${i}/lib/index.js`, { size: 1000 + i }), entry(`node_modules/pkg${i}/package.json`, { size: 10 }));
  }
  const s = sizesOf(listing(entries), () => 'k');
  assert.equal(s.folders[0]!.path, 'node_modules/', 'it splits into 1,000 folders, so it is listed');
  assert.equal(s.folders[1]!.path, 'node_modules/pkg999/');
  assert.equal(s.folders[1]!.bytes, 1999 + 10);
  assert.ok(!s.folders.some((f) => f.path.endsWith('/lib/') && f.bytes === s.folders[1]!.bytes), 'pkg999/lib/ holds less than pkg999/');
  assert.equal(s.folders.length, 10);
});
