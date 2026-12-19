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

test('a Windows folder moves its files whatever the case and the slashes they were kept with', () => {
  const move = folder('C:\\Users\\Me\\Docs', 'D:/Archive/docs');
  assert.equal(remap(move, 'c:/users/me/docs/Sub/Note.md'), 'D:/Archive/docs/Sub/Note.md');
  assert.equal(remap(move, 'C:\\Users\\Me\\Docs\\a.md'), 'D:/Archive/docs/a.md');
  assert.equal(remap(move, 'C:/Users/Me/Docs'), 'D:/Archive/docs');
  assert.equal(remap(move, 'C:/Users/Me/DocsX/a.md'), null);
  assert.equal(remap(move, 'C:/Users/Me/Other/a.md'), null);
  // The same letters on another system are another path: a backslash is a file-name character, and case counts.
  assert.equal(remap(folder('/Users/Me/Docs', '/x'), '/users/me/docs/a.md'), null);
  assert.equal(remap(folder('/a/b', '/x'), '/a\\b/c.md'), null);
});

test('a Windows file renamed only in case moves its entry, and a record keeps no second copy of it', () => {
  const move = file('C:/Docs/Notes.md', 'C:\\Docs\\notes.md');
  assert.deepEqual(remapRecord({ 'c:/docs/NOTES.md': 1, 'C:/Docs/z.md': 2 }, move), { 'C:/Docs/z.md': 2, 'C:/Docs/notes.md': 1 });
  // The key already spelled as the new name is the file itself, not a stranger to drop.
  assert.equal(remapRecord({ 'C:/Docs/notes.md': 1 }, move), null);
  assert.equal(lands(folder('C:/a', 'C:/B'), 'c:/b/x.md'), true);
  assert.equal(lands({ ...folder('C:/a', 'C:/B'), again: true }, 'c:/b/x.md'), false);
});
