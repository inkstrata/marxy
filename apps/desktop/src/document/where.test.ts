// Where a file is when a rename of it is about to be followed (document/where.ts), over a plain fake disk.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sameFolder, whereIs } from './where.ts';

/** A disk that holds `files`; `real` is how it spells a path. */
const diskOf = (files: string[], real: (path: string) => string = (path) => path) => {
  const marked: string[] = [];
  return {
    marked,
    stat: async (path: string) => (files.includes(path) ? { path, size: 1, mtimeMs: 1, isDir: false } : null),
    realPath: async (path: string) => real(path),
    markOpened: async (path: string) => void marked.push(path),
  };
};

test('a file is at its new name, still or again at the old one, or at neither, and only a new name it went to is marked as opened', async () => {
  const asked = async (files: string[]) => {
    const disk = diskOf(files);
    return [await whereIs(disk, '/r/a.md', '/r/sub/b.md'), disk.marked];
  };
  assert.deepEqual(await asked(['/r/sub/b.md']), ['moved', ['/r/sub/b.md']]);
  assert.deepEqual(await asked(['/r/a.md', '/r/sub/b.md']), ['stays', []]);
  assert.deepEqual(await asked(['/r/a.md']), ['stays', []]);
  assert.deepEqual((await asked([]))[0], 'lost');
});

test('a change of case only is a move where both names are one file, and the old name stays where they are two', async () => {
  const both = ['/r/a.md', '/r/A.md'];
  assert.equal(await whereIs(diskOf(both, () => '/r/A.md'), '/r/a.md', '/r/A.md'), 'moved');
  assert.equal(await whereIs(diskOf(both), '/r/a.md', '/r/A.md'), 'stays');
});

test('a disk that cannot be asked has the file at neither: a page stays with its text', async () => {
  const disk = { ...diskOf([]), stat: async () => Promise.reject(new Error('permission denied')) };
  assert.equal(await whereIs(disk, '/r/a.md', '/r/b.md'), 'lost');
});

test('two paths are in one folder, read as Windows reads it there', () => {
  assert.equal(sameFolder('/r/a.md', '/r/b.md'), true);
  assert.equal(sameFolder('/r/a.md', '/r/sub/a.md'), false);
  assert.equal(sameFolder('/r/a.md', '/R/a.md'), false);
  assert.equal(sameFolder('C:\\r\\a.md', 'c:/R/b.md'), true);
});
