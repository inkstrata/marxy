// Renames heard for a window's files (files/heard.ts), over plain fakes: which are followed, and which must not be.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FileStat } from '@marxy/shell-api';
import { createRenamesHeard } from './heard.ts';

function setUp(tabs: string[], opts: { disk?: string[]; lost?: string[]; stat?: () => Promise<FileStat | null>; known?: string[]; real?: (path: string) => string; own?: string[] } = {}) {
  const moves: string[] = [];
  const marked: string[] = [];
  const own = new Set(opts.own);
  /** Names at which the page finds no file. */
  const lost = new Set(opts.lost);
  const disk = new Set(opts.disk);
  const heard = createRenamesHeard({
    shell: {
      stat: opts.stat ?? (async (path) => (disk.has(path) ? { path, size: 1, mtimeMs: 1, isDir: false } : null)),
      markOpened: async (path) => void marked.push(path),
      realPath: async (path) => (opts.real ?? ((p) => p))(path),
    },
    known: () => opts.known ?? [],
    own: (path) =>
      own.has(path)
        ? async (to) => {
            if (disk.has(path)) return 'stays';
            if (lost.has(to)) return 'lost';
            moves.push(`page ${path} > ${to}`);
            own.delete(path);
            own.add(to);
            tabs.splice(0, tabs.length, ...tabs.map((t) => (t === path ? to : t)));
            return 'moved';
          }
        : null,
    move: async (from, to) => {
      moves.push(`${from} > ${to}`);
      tabs.splice(0, tabs.length, ...tabs.map((t) => (t.toLowerCase() === from.toLowerCase() ? to : t)));
    },
  });
  const off = heard.tabs(() => tabs);
  return { heard, moves, marked, own, disk, off };
}
const renamed = (path: string, to: string) => ({ kind: 'renamed' as const, path, to });

test('a tab nothing holds goes to the new name, once however many watches hear it, and through two renames in a row', async () => {
  const tabs = ['/r/a.md', '/r/b.md'];
  const { heard, moves, marked } = setUp(tabs, { disk: ['/r/d.md'] });
  void heard.hear([renamed('/r/b.md', '/r/c.md'), renamed('/r/other.md', '/r/else.md')]);
  void heard.hear([renamed('/r/b.md', '/r/c.md')]);
  await heard.hear([renamed('/r/c.md', '/r/sub/d.md')]);
  assert.deepEqual(moves, ['/r/b.md > /r/c.md', '/r/c.md > /r/sub/d.md']);
  assert.deepEqual(marked, ['/r/c.md', '/r/sub/d.md'], 'and only the reader\'s own files are marked as opened');
  assert.deepEqual(tabs, ['/r/a.md', '/r/sub/d.md']);
});

test('a file a page shows is taken to its new name by its page, once however many watches hear it, and on from there', async () => {
  const tabs = ['/r/a.md'];
  const { heard, moves, marked } = setUp(tabs, { own: ['/r/a.md'] });
  void heard.hear([renamed('/r/a.md', '/r/b.md')]);
  await heard.hear([renamed('/r/a.md', '/r/b.md'), renamed('/r/b.md', '/r/sub/c.md')]);
  assert.deepEqual(moves, ['page /r/a.md > /r/b.md', 'page /r/b.md > /r/sub/c.md']);
  assert.deepEqual(marked, [], 'the page marks its file itself');
});

test('a page that did not find its file at the new name goes to where it is said to have gone from there, and not after another file', async () => {
  const on = setUp(['/r/a.md'], { own: ['/r/a.md'], lost: ['/r/x.md', '/r/y.md'] });
  await on.heard.hear([renamed('/r/a.md', '/r/x.md')]);
  assert.deepEqual(on.moves, []);
  await on.heard.hear([renamed('/r/x.md', '/r/y.md')]);
  await on.heard.hear([renamed('/r/y.md', '/r/z.md')]);
  assert.deepEqual(on.moves, ['page /r/a.md > /r/z.md']);
  const other = setUp(['/r/a.md'], { own: ['/r/a.md'], lost: ['/r/x.md'] });
  void other.heard.hear([renamed('/r/a.md', '/r/x.md')]);
  await other.heard.hear([{ kind: 'created', path: '/r/x.md' }]);
  await other.heard.hear([renamed('/r/x.md', '/r/z.md')]);
  assert.deepEqual(other.moves, [], 'the file made at that name since is another');
  const taken = setUp(['/r/a.md'], { own: ['/r/a.md'], lost: ['/r/x.md'] });
  await taken.heard.hear([renamed('/r/a.md', '/r/x.md')]);
  await taken.heard.hear([renamed('/r/b.md', '/r/x.md')]);
  await taken.heard.hear([renamed('/r/x.md', '/r/z.md')]);
  assert.deepEqual(taken.moves, [], 'and so is one moved there');
});

test('each step of a page\'s file that went on, heard by two watches, is one step', async () => {
  const { heard, moves } = setUp(['/r/a.md'], { own: ['/r/a.md'], lost: ['/r/x.md', '/r/y.md'] });
  for (const [from, to] of [['/r/a.md', '/r/x.md'], ['/r/x.md', '/r/y.md'], ['/r/y.md', '/r/z.md']] as const) {
    void heard.hear([renamed(from, to)]);
    await heard.hear([renamed(from, to)]);
  }
  assert.deepEqual(moves, ['page /r/a.md > /r/z.md']);
});

test('an open file whose name is given back a moment after it went stays where it is; one the page leaves meanwhile goes with its tab', async () => {
  const back = setUp(['/r/a.md'], { own: ['/r/a.md'] });
  const heard = back.heard.hear([renamed('/r/a.md', '/r/old/a.md')]);
  setTimeout(() => back.disk.add('/r/a.md'), 10);
  await heard;
  assert.deepEqual([back.moves, back.marked], [[], []]);
  const left = setUp(['/r/a.md'], { own: ['/r/a.md'] });
  const gone = left.heard.hear([renamed('/r/a.md', '/r/sub/a.md')]);
  setTimeout(() => left.own.delete('/r/a.md'), 10);
  await gone;
  assert.deepEqual(left.moves, ['/r/a.md > /r/sub/a.md']);
});

test('a file moved aside and written afresh keeps its tab at its own name', async () => {
  const { heard, moves } = setUp(['/r/a.md'], { disk: ['/r/a.md'] });
  await heard.hear([renamed('/r/a.md', '/r/a.md~')]);
  assert.deepEqual(moves, []);
});

test('a file gone while another came, or replaced in place, is no rename', async () => {
  const { heard, moves } = setUp(['/r/a.md']);
  await heard.hear([{ kind: 'removed', path: '/r/a.md' }, { kind: 'created', path: '/r/a2.md' }, { kind: 'renamed', path: '/r/a.md' }]);
  assert.deepEqual(moves, []);
});

test('a change of case only is followed, though the old name still finds the file; a Windows tab is found in any case', async () => {
  const { heard, moves } = setUp(['C:/r/notes.md'], { disk: ['C:/r/Notes.md', 'C:/r/notes.md'] });
  await heard.hear([renamed('C:/r/Notes.md', 'C:/r/NOTES.md')]);
  assert.deepEqual(moves, ['C:/r/Notes.md > C:/r/NOTES.md']);
});

test('nothing moves when the old name cannot be asked about, and the next rename is still followed', async () => {
  let fail = true;
  const { heard, moves } = setUp(['/r/a.md'], {
    stat: async () => {
      if (fail) throw new Error('permission denied');
      return null;
    },
  });
  await heard.hear([renamed('/r/a.md', '/r/b.md')]);
  assert.deepEqual(moves, []);
  fail = false;
  await heard.hear([renamed('/r/a.md', '/r/b.md')]);
  assert.deepEqual(moves, ['/r/a.md > /r/b.md']);
});

test('a tab shown while the old name is asked about is taken there by its page', async () => {
  const at = setUp(['/r/a.md'], {
    stat: async () => {
      at.own.add('/r/a.md');
      return null;
    },
  });
  await at.heard.hear([renamed('/r/a.md', '/r/b.md')]);
  assert.deepEqual(at.moves, ['page /r/a.md > /r/b.md']);
});

test('of a checkout\'s thousands of renames only the tabs\' are asked about, and one renamed on within the batch still is', async () => {
  let asked = 0;
  const { heard, moves } = setUp(['/r/a.md'], { stat: async () => (asked++, null) });
  const others = Array.from({ length: 5000 }, (_, i) => renamed(`/r/x${i}.md`, `/r/y${i}.md`));
  await heard.hear([...others, renamed('/r/a.md', '/r/b.md'), renamed('/r/b.md', '/r/c.md')]);
  assert.equal(asked, 2);
  assert.deepEqual(moves, ['/r/a.md > /r/b.md', '/r/b.md > /r/c.md']);
});

test('a folder renamed in a watched project takes what is kept for each file in it, tab or not, and opens none', async () => {
  const known = ['/r/old/pinned.md', '/r/old/sub/noted.md', '/r/else.md'];
  const { heard, moves, marked } = setUp(['/r/old/tab.md'], { known });
  await heard.hear(['tab.md', 'pinned.md', 'sub/noted.md', 'unknown.md'].map((f) => renamed(`/r/old/${f}`, `/r/new/${f}`)));
  assert.deepEqual(moves, ['tab.md', 'pinned.md', 'sub/noted.md'].map((f) => `/r/old/${f} > /r/new/${f}`));
  assert.deepEqual(marked, ['/r/new/tab.md'], 'only a file with a tab is one the reader has open');
});

test('a change of case finds the file under its old name too: it is followed where that is the same file, and only there', async () => {
  const both = ['/r/a.md', '/r/A.md'];
  const same = setUp(['/r/a.md'], { disk: both, real: () => '/r/A.md' });
  await same.heard.hear([renamed('/r/a.md', '/r/A.md')]);
  assert.deepEqual(same.moves, ['/r/a.md > /r/A.md']);
  const two = setUp(['/r/a.md'], { disk: both, real: (path) => path });
  await two.heard.hear([renamed('/r/a.md', '/r/A.md')]);
  assert.deepEqual(two.moves, [], 'the old name has a file of its own again');
});
