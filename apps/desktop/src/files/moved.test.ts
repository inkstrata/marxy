// What follows a path: the one owner's mapping of a moved path, and the order and the failures of its holders.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createMoved, lands, remap, remapList, remapRecord, type PathMove } from './moved.ts';

const file = (from: string, to: string): PathMove => ({ from, to, folder: false });
const folder = (from: string, to: string): PathMove => ({ from, to, folder: true });

test('a file moves only itself; a folder moves every path under it and no sibling that shares its prefix', () => {
  assert.equal(remap(file('/r/a.md', '/r/b.md'), '/r/a.md'), '/r/b.md');
  assert.equal(remap(file('/r/a.md', '/r/b.md'), '/r/a.md.bak'), null);
  assert.equal(remap(file('/r/a', '/r/b'), '/r/a/x.md'), null);
  assert.equal(remap(folder('/r/a', '/r/b'), '/r/a/x/y.md'), '/r/b/x/y.md');
  assert.equal(remap(folder('/r/a', '/r/b'), '/r/ab/x.md'), null);
  assert.equal(remap(folder('/r/a/', '/r/b/'), '/r/a/x.md'), '/r/b/x.md');
  assert.equal(remap(file('/r/a.md', '/r/a.md'), '/r/a.md'), null);
});

test('a case-only rename is a move, and the entry under the old spelling ends under the new one only', () => {
  const move = file('C:/Docs/Notes.md', 'C:/Docs/notes.md');
  const out = remapRecord({ 'C:/Docs/Notes.md': 1, 'C:/Docs/other.md': 2 }, move);
  assert.deepEqual(out, { 'C:/Docs/other.md': 2, 'C:/Docs/notes.md': 1 });
  assert.deepEqual(remapList(['C:/Docs/Notes.md', 'x'], move), ['C:/Docs/notes.md', 'x']);
});

test('a record keeps what the move does not touch, drops what it lands on, and says nothing changed with null', () => {
  assert.equal(remapRecord({ '/r/z.md': 1 }, file('/r/a.md', '/r/b.md')), null);
  assert.deepEqual(remapRecord({ '/r/a.md': 'moved', '/r/b.md': 'replaced', '/r/c.md': 'kept' }, file('/r/a.md', '/r/b.md')), { '/r/b.md': 'moved', '/r/c.md': 'kept' });
  // The file it lands on had no entry of its own to move: what the name held was another file's.
  assert.deepEqual(remapRecord({ '/r/b.md': 'replaced' }, file('/r/a.md', '/r/b.md')), {});
  assert.deepEqual(remapRecord({ '/r/a/x.md': 1, '/r/a/y/z.md': 2, '/r/other.md': 3 }, folder('/r/a', '/r/b')), { '/r/other.md': 3, '/r/b/x.md': 1, '/r/b/y/z.md': 2 });
  assert.equal(lands(folder('/r/a', '/r/b'), '/r/b/x.md'), true);
  assert.equal(lands(file('/r/a.md', '/r/b.md'), '/r/b.md.bak'), false);
});

test('a list is moved in place and a path it already held under the new name is not listed twice', () => {
  assert.deepEqual(remapList(['/r/new.md', '/r/a.md', '/r/c.md'], file('/r/a.md', '/r/new.md')), ['/r/new.md', '/r/c.md']);
  assert.equal(remapList(['/r/c.md'], file('/r/a.md', '/r/new.md')), null);
});

test('holders run in the order they registered, moves in the order they were said, and a failing holder does not stop the rest', async () => {
  const moved = createMoved();
  const seen: string[] = [];
  moved.register('one', async (m) => {
    await new Promise((r) => setTimeout(r, 5));
    seen.push(`one ${m.from}>${m.to}`);
  });
  moved.register('bad', () => {
    throw new Error('disk full');
  });
  const off = moved.register('three', (m) => void seen.push(`three ${m.folder ? 'folder' : 'file'}`));
  const warn = console.warn;
  console.warn = () => {};
  try {
    const first = moved.move('/a', '/b');
    const second = moved.move('/b', '/c', { folder: true });
    assert.deepEqual(await first, ['bad']);
    assert.deepEqual(await second, ['bad']);
    assert.deepEqual(seen, ['one /a>/b', 'three file', 'one /b>/c', 'three folder']);
    off();
    assert.deepEqual(await moved.move('/c', '/d'), ['bad']);
    assert.equal(seen.length, 5);
    // A move onto itself says nothing to anyone.
    assert.deepEqual(await moved.move('/d', '/d'), []);
    assert.equal(seen.length, 5);
  } finally {
    console.warn = warn;
  }
});
