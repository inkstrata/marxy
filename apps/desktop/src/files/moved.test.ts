// What follows a path: the one owner's mapping of a moved path, and the order and the failures of its holders.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createMoved, lands, moveMap, moveSet, remap, remapList, remapRecord, sameFolder, type PathMove } from './moved.ts';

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

test('a move said twice is the same move the second time, so what the first filed under the new name is not dropped; a rename back is a move', async () => {
  const moved = createMoved();
  const kept = new Map([['/r/a.md', 'mine'], ['/r/b.md', "another file's"]]);
  moved.register('kept', (m) => void moveMap(kept, m));
  await Promise.all([moved.move('/r/a.md', '/r/b.md'), moved.move('/r/a.md', '/r/b.md')]);
  assert.deepEqual([...kept], [['/r/b.md', 'mine']]);
  await moved.move('/r/b.md', '/r/a.md');
  assert.deepEqual([...kept], [['/r/a.md', 'mine']]);
  await moved.move('/r/a.md', '/r/b.md');
  assert.deepEqual([...kept], [['/r/b.md', 'mine']]);
});

test('a map says every name it touched, joins two entries that meet, and a set follows the same rules', () => {
  const map = new Map([['/r/a.md', 'late'], ['/r/b.md', 'first'], ['/r/c.md', 'c']]);
  const again = { ...file('/r/a.md', '/r/b.md'), again: true };
  assert.deepEqual(moveMap(map, again, (m, there) => `${there}+${m}`), ['/r/a.md', '/r/b.md']);
  assert.deepEqual([...map].sort(), [['/r/b.md', 'first+late'], ['/r/c.md', 'c']]);
  assert.deepEqual(moveMap(map, file('/r/x.md', '/r/y.md')), []);
  const set = new Set(['C:/Docs/Notes.md', 'C:/Docs/z.md']);
  assert.equal(moveSet(set, file('C:/Docs/Notes.md', 'C:/Docs/notes.md')), true);
  assert.deepEqual([...set].sort(), ['C:/Docs/notes.md', 'C:/Docs/z.md']);
  assert.equal(moveSet(set, file('C:/Docs/none.md', 'C:/Docs/some.md')), false);
});

test('a move said again with others between is still the same; the same names long after are another file', async () => {
  let time = 0;
  const moved = createMoved(() => time);
  const kept = new Map([['/r/a.log', 'a'], ['/r/x.md', 'x']]);
  moved.register('kept', (m) => void moveMap(kept, m));
  for (const [from, to] of [['/r/a.log', '/r/b.log'], ['/r/x.md', '/r/y.md'], ['/r/a.log', '/r/b.log'], ['/r/x.md', '/r/y.md']] as const) await moved.move(from, to);
  assert.deepEqual([...kept].sort(), [['/r/b.log', 'a'], ['/r/y.md', 'x']]);
  time = 60_000;
  await moved.move('/r/a.log', '/r/b.log');
  assert.deepEqual([...kept], [['/r/y.md', 'x']], 'the name is another file\'s now, and what it held went with the one replaced');
});

test('what a move lands on stays when a holder asks to keep it', () => {
  const map = new Map([['/r/b.md', 'theirs']]);
  assert.deepEqual(moveMap(map, file('/r/a.md', '/r/b.md'), undefined, 'keep'), []);
  assert.deepEqual([...map], [['/r/b.md', 'theirs']]);
});

test('two paths are in one folder, read as Windows reads it there', () => {
  assert.equal(sameFolder('/r/a.md', '/r/b.md'), true);
  assert.equal(sameFolder('/r/a.md', '/r/sub/a.md'), false);
  assert.equal(sameFolder('/r/a.md', '/R/a.md'), false);
  assert.equal(sameFolder('C:\\r\\a.md', 'c:/R/b.md'), true);
});
