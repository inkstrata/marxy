// One spelling for each file (files/spelling.ts), over a fake disk that says for itself whether case tells files apart.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSpelling } from './spelling.ts';

/** `files` by their real paths. `links`: a folder's other name, and the folder it leads to. */
function setUp(files: string[], known: string[], opts: { caseTells?: boolean; links?: Record<string, string>; asked?: string[] } = {}) {
  const moves: string[] = [];
  const kept = new Set(known);
  const loose = (path: string): string => (opts.caseTells ? path : path.normalize('NFC').toLowerCase());
  const real = (path: string): string | null => {
    let at = path;
    for (const [from, to] of Object.entries(opts.links ?? {})) if (loose(at).startsWith(`${loose(from)}/`)) at = to + at.slice(from.length);
    return files.find((f) => loose(f) === loose(at)) ?? null;
  };
  /** The folder at `path`: the head of a file under it. */
  const folder = (path: string): string | null => {
    const link = Object.entries(opts.links ?? {}).find(([from]) => loose(path) === loose(from) || loose(path).startsWith(`${loose(from)}/`));
    const at = link ? link[1] + path.slice(link[0].length) : path;
    return files.find((f) => loose(f).startsWith(`${loose(at)}/`))?.slice(0, at.length) ?? null;
  };
  const mark = async (path: string): Promise<string> => {
    const at = folder(path);
    if (at === null) throw Object.assign(new Error('gone'), { code: 'not-found' });
    return at;
  };
  const spelling = createSpelling({
    shell: {
      markOpened: async (path) => real(path),
      realPath: async (path) => {
        opts.asked?.push(path);
        const at = real(path);
        if (at === null) throw Object.assign(new Error('gone'), { code: 'not-found' });
        return at;
      },
    },
    known: () => kept,
    move: async (from, to) => {
      moves.push(`${from} > ${to}`);
      kept.delete(from);
      kept.add(to);
    },
  });
  return { spelling, mark, moves, kept };
}

test('a file asked for in another case opens under the name the disk has, and what was kept under every other spelling joins it', async () => {
  const { spelling, moves, kept } = setUp(['C:/r/Notes.md'], ['C:/R/NOTES.md', 'C:/r/other.md', 'C:/r/Notes.md']);
  assert.equal(await spelling.opened('c:/r/notes.md'), 'C:/r/Notes.md');
  assert.deepEqual(moves, ['c:/r/notes.md > C:/r/Notes.md', 'C:/R/NOTES.md > C:/r/Notes.md']);
  assert.deepEqual([...kept].sort(), ['C:/r/Notes.md', 'C:/r/other.md']);
});

test('where case tells files apart, two names are two files and nothing of one goes to the other', async () => {
  for (const files of [['/r/README.md', '/r/readme.md'], ['C:/wsl/README.md', 'C:/wsl/readme.md']]) {
    const { spelling, moves } = setUp(files, files, { caseTells: true });
    assert.equal(await spelling.opened(files[1]!), files[1]);
    await spelling.join(files[0]!);
    assert.deepEqual(moves, []);
  }
  // The other file is gone from the disk: what was kept for it is still its own.
  const gone = setUp(['/r/readme.md'], ['/r/README.md'], { caseTells: true });
  assert.equal(await gone.spelling.opened('/r/readme.md'), '/r/readme.md');
  assert.deepEqual(gone.moves, []);
});

test('an accent composed another way is the same file where the disk says so', async () => {
  const composed = '/n/caf\u00e9.md';
  const { spelling, moves } = setUp([composed], ['/n/cafe\u0301.md']);
  assert.equal(await spelling.opened('/n/cafe\u0301.md'), composed);
  assert.deepEqual(moves, [`/n/cafe\u0301.md > ${composed}`]);
});

test('a folder reached through a link keeps the way the reader took, and only the names after it are respelled', async () => {
  const { spelling } = setUp(['C:/real/Sub/Notes.md'], [], { links: { 'C:/link': 'C:/real' } });
  assert.equal(await spelling.opened('C:/link/sub/notes.md'), 'C:/link/Sub/Notes.md');
});

test('a link whose target differs from it only in case keeps its own name: the target\'s is not in its folder', async () => {
  // `/r/readme.md` leads to `/docs/README.md`, on a disk where case tells files apart: `/r/README.md` is nothing.
  const spelling = createSpelling({
    shell: {
      markOpened: async () => '/docs/README.md',
      realPath: async (path) => {
        if (path === '/r/readme.md' || path === '/docs/README.md') return '/docs/README.md';
        throw new Error('not found');
      },
    },
    known: () => [],
    move: async () => assert.fail('nothing moves'),
  });
  assert.equal(await spelling.opened('/r/readme.md'), '/r/readme.md');
});

test('a path that is not there, or a shell that will not say, is opened as it was asked for', async () => {
  const { spelling, moves } = setUp([], ['C:/r/A.md']);
  assert.equal(await spelling.opened('C:/r/a.md'), 'C:/r/a.md');
  assert.deepEqual(moves, []);
  const silent = createSpelling({ shell: { markOpened: async () => null, realPath: async () => assert.fail('never asked') }, known: () => [], move: async () => undefined });
  assert.equal(await silent.opened('C:/r/a.md'), 'C:/r/a.md');
});

test('an open with nothing kept under another spelling asks the disk nothing more', async () => {
  const asked: string[] = [];
  const { spelling } = setUp(['C:/r/a.md'], ['C:/r/a.md', 'C:/r/b.md'], { asked });
  await spelling.opened('C:/r/a.md');
  await spelling.join('C:/r/a.md');
  assert.deepEqual(asked, []);
});

test('a column page is on its folder as the disk spells it, the name picked kept, and nothing kept under a path moves', async () => {
  const { spelling, moves, mark } = setUp(['C:/Users/ada/Notes/a.md'], ['C:/users/ADA/notes']);
  assert.equal(await spelling.address('marxy:files:C:/USERS/Ada/notes#pick=A%20b.md', mark), 'marxy:files:C:/Users/ada/Notes#pick=A%20b.md');
  assert.equal(await spelling.address('marxy:files:C:/Users/ada', mark), 'marxy:files:C:/Users/ada');
  assert.deepEqual(moves, []);
  const linked = setUp(['C:/real/Sub/a.md'], [], { links: { 'C:/link': 'C:/real' } });
  assert.equal(await linked.spelling.address('marxy:files:C:/link/SUB', linked.mark), 'marxy:files:C:/link/Sub', 'by the way the reader took');
});

test('a column page on a folder that is not there, or that only differs in case where case tells, stays as asked; so does any other page', async () => {
  const { spelling, mark } = setUp(['/r/Notes/a.md'], [], { caseTells: true });
  for (const address of ['marxy:files:/r/notes', 'marxy:files:/r/Gone#pick=a.md', 'marxy:files', 'marxy:reply:/r/NOTES/a.md', 'marxy:tray']) {
    assert.equal(await spelling.address(address, mark), address);
  }
});

test('a folder the column page refuses is not told to the shell', async () => {
  const { spelling } = setUp(['/r/Notes/a.md'], []);
  const told: string[] = [];
  const mark = async (path: string): Promise<string> => (told.push(path), path);
  for (const folder of ['rel/a', '//server/share/x', '\\\\server\\share\\x', '/r/../r']) await spelling.address(`marxy:files:${folder}`, mark);
  assert.deepEqual(told, []);
  await spelling.address('marxy:files:/r/Notes', mark);
  assert.deepEqual(told, ['/r/Notes']);
});
