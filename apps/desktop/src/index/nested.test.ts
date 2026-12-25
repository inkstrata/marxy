// Folders held one inside the other: with no repository, a file opened in a folder and one opened in a folder under it
// make both folders roots. A file is listed once whatever roots hold it, letting go of one root leaves it, and a file in
// both is read once, in whichever order the two were opened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createIndexService, type IndexServiceOptions } from './service.ts';
import { startTreeWatches } from '../collection/watch.ts';
import { createMemoryShell } from '../shell/memory.ts';

const enc = (s: string) => new TextEncoder().encode(s);
type Files = Record<string, string>;

const NOTES: Files = {
  '/n/a.md': '# A\n',
  '/n/other/d.md': '# D\n',
  '/n/sub/b.md': '# B\n',
  '/n/sub/deep/c.md': '# C\n',
};

async function held(files: Files, opts: IndexServiceOptions & { readonly refuse?: string; readonly deny?: string } = {}) {
  const all: Files = opts.deny === undefined ? files : { ...files, '/collection.toml': `[deny]\nglobs = ${opts.deny}\n` };
  const shell = createMemoryShell(Object.fromEntries(Object.entries(all).map(([p, s]) => [p, enc(s)])));
  const watch = shell.watch;
  shell.watch = async (root, onEvents, o) => {
    if (root === opts.refuse) throw new Error('too many files');
    return watch(root, onEvents, o);
  };
  // The write of a snapshot does not wait here.
  const index = createIndexService(shell, { later: (_ms, fn) => void setTimeout(fn, 0), ...opts });
  const trees = startTreeWatches({ shell, index });
  const rest = async () => {
    await trees.settled();
    await index.settled();
  };
  return {
    shell,
    index,
    rest,
    stop: () => trees.stop(),
    async open(...paths: string[]) {
      for (const path of paths) {
        await index.ensureFor(path);
        await rest();
      }
    },
    /** Writes `path` and tells every watch. */
    async write(path: string, text: string) {
      await shell.writeFileAtomic(path, enc(text));
      shell.emit([{ kind: 'created', path }]);
      await rest();
    },
    listed: () => index.entries().map((e) => e.path).sort(),
    rootOf: (path: string) => index.entries().filter((e) => e.path === path).map((e) => e.root),
    heads: (path: string) => shell.calls.filter((c) => c.method === 'readHead' && c.args[0] === path).length,
  };
}

const all = Object.keys(NOTES).sort();

for (const [name, order] of [
  ['the outer folder first', ['/n/a.md', '/n/sub/b.md']],
  ['the inner folder first', ['/n/sub/b.md', '/n/a.md']],
] as const) {
  test(`${name}: a file both folders hold is listed once, under the nearer`, async () => {
    const h = await held(NOTES);
    await h.open(...order);
    assert.deepEqual([...h.index.roots()].sort(), ['/n', '/n/sub'], 'both stay roots');
    assert.deepEqual(h.listed(), all);
    for (const path of ['/n/sub/b.md', '/n/sub/deep/c.md']) assert.deepEqual(h.rootOf(path), ['/n/sub'], path);
    for (const path of ['/n/a.md', '/n/other/d.md']) assert.deepEqual(h.rootOf(path), ['/n'], path);
    // Going back to the other file changes which is in front, and no file's folder.
    await h.open(order[0]);
    assert.deepEqual(h.listed(), all);
    assert.deepEqual(h.rootOf('/n/sub/b.md'), ['/n/sub']);
    h.stop();
  });

  test(`${name}: a file they share is read once, and again only when it has changed`, async () => {
    const h = await held(NOTES);
    await h.open(order[0]);
    // Changed where nothing watches yet, as at a start: no event tells of it.
    await h.shell.writeFileAtomic('/n/sub/deep/c.md', enc('# Changed since\n'));
    await h.open(order[1]);
    for (const path of all) assert.equal(h.heads(path), path === '/n/sub/deep/c.md' ? 2 : 1, path);
    h.index.dropRoot(order[0] === '/n/a.md' ? '/n' : '/n/sub');
    assert.equal(h.index.entries().find((e) => e.path === '/n/sub/deep/c.md')?.title, 'Changed since', 'as the later walk found it');
    h.stop();
  });

  test(`${name}: letting go of either leaves every file the other holds`, async () => {
    for (const gone of ['/n', '/n/sub']) {
      const h = await held(NOTES);
      await h.open(...order);
      h.index.dropRoot(gone);
      const kept = gone === '/n' ? ['/n/sub/b.md', '/n/sub/deep/c.md'] : all;
      assert.deepEqual(h.listed(), kept, `without ${gone}`);
      assert.deepEqual(h.rootOf('/n/sub/b.md'), [gone === '/n' ? '/n/sub' : '/n']);
      h.stop();
    }
  });

  test(`${name}: a file written, changed or gone in the shared folder is told once, and holds when one root is let go`, async () => {
    const h = await held(NOTES);
    await h.open(...order);
    await h.write('/n/sub/new.md', '# New\n');
    assert.deepEqual(h.listed(), [...all, '/n/sub/new.md'].sort());
    h.shell.remove('/n/sub/b.md');
    h.shell.emit([{ kind: 'removed', path: '/n/sub/b.md' }]);
    await h.rest();
    const now = [...all.filter((p) => p !== '/n/sub/b.md'), '/n/sub/new.md'].sort();
    assert.deepEqual(h.listed(), now);
    h.index.dropRoot('/n/sub');
    assert.deepEqual(h.listed(), now);
    h.stop();
  });
}

test('a tab closed on the inner folder lets it go: its files are the outer folder\'s', async () => {
  let shown = ['/n/a.md', '/n/sub/b.md'];
  const h = await held(NOTES, { inUse: () => shown });
  await h.open('/n/sub/b.md', '/n/a.md');
  shown = ['/n/a.md'];
  await h.index.sweep();
  assert.deepEqual(h.index.roots(), ['/n']);
  assert.deepEqual(h.listed(), all);
  assert.deepEqual(h.rootOf('/n/sub/b.md'), ['/n']);
  h.stop();
});

test('what the outer folder ignores in the inner one is still listed once the inner one is opened', async () => {
  const files = { ...NOTES, '/n/.gitignore': 'draft.md\ndeep/\n', '/n/sub/draft.md': '# Draft\n' };
  for (const order of [['/n/a.md', '/n/sub/b.md'], ['/n/sub/b.md', '/n/a.md']]) {
    const h = await held(files);
    await h.open(...order);
    assert.deepEqual(h.listed(), [...all, '/n/sub/draft.md'].sort(), order.join(' then '));
    h.index.dropRoot('/n/sub');
    assert.deepEqual(h.listed(), ['/n/a.md', '/n/other/d.md', '/n/sub/b.md'], 'the outer folder keeps to its own rules');
    h.stop();
  }
});

test('a file the outer folder ignores that came after its walk is listed once the inner folder is opened', async () => {
  const h = await held({ ...NOTES, '/n/.gitignore': 'draft.md\n' });
  await h.open('/n/a.md');
  await h.write('/n/sub/draft.md', '# Draft\n');
  await h.open('/n/sub/b.md');
  assert.deepEqual(h.listed(), [...all, '/n/sub/draft.md'].sort());
  h.stop();
});

test('an inner folder opened after the outer one keeps its own ignore rules, and leaves the same folders to the watch', async () => {
  const files = { ...NOTES, '/n/sub/.gitignore': 'gen/\n*.log\n', '/n/sub/gen/x.md': '# X\n', '/n/sub/y.log': 'y\n' };
  const h = await held(files);
  await h.open('/n/a.md', '/n/sub/b.md');
  assert.deepEqual(h.listed(), all);
  assert.deepEqual(h.index.ignoredFolders('/n/sub'), ['/n/sub/gen']);
  await h.write('/n/sub/z.log', 'z\n');
  assert.deepEqual(h.listed(), all, 'a new file is judged by them too');
  h.stop();
});

test('a file written in the inner folder while nothing watched the outer one is listed once the inner one is opened', async () => {
  const unseen = (h: Awaited<ReturnType<typeof held>>) => h.shell.writeFileAtomic('/n/sub/unseen.md', enc('# Unseen\n'));
  const now = [...all, '/n/sub/unseen.md'].sort();
  const refused = await held(NOTES, { refuse: '/n' });
  await refused.open('/n/a.md');
  await unseen(refused);
  await refused.open('/n/sub/b.md');
  assert.deepEqual(refused.listed(), now, 'the watch is refused');
  refused.stop();
  const recent = await held(NOTES);
  await recent.index.ensureRoot('/n', { recent: true });
  await unseen(recent);
  await recent.open('/n/a.md', '/n/sub/b.md');
  assert.deepEqual(recent.listed(), now, 'a recent folder, watched only once a file in it is opened');
  recent.stop();
  const left = await held({ ...NOTES, '/w/x.md': '# X\n' });
  await left.open('/n/a.md', '/w/x.md');
  await unseen(left);
  await left.open('/n/a.md', '/n/sub/b.md');
  assert.deepEqual(left.listed(), [...now, '/w/x.md'], 'a folder left for another and come back to');
  left.stop();
});

test('a folder inside that ignores all it holds stays out, whichever was opened first', async () => {
  for (const order of [['/n/a.md', '/n/sub/b.md'], ['/n/sub/b.md', '/n/a.md']]) {
    const h = await held({ ...NOTES, '/n/sub/cache/.gitignore': '*\n', '/n/sub/cache/old.md': '# Old\n' });
    await h.open(...order);
    await h.write('/n/sub/cache/new.md', '# New\n');
    assert.deepEqual(h.listed(), all, order.join(' then '));
    h.stop();
  }
});

test('an outer folder cut short by its size leaves the inner one whole', async () => {
  const home = { config: '/u/ada/Library/Application Support/marxy', data: '/data' };
  const files: Files = { '/u/ada/a.md': '# A\n', '/u/ada/notes/work/deep/b.md': '# B\n', '/u/ada/notes/work/deep/er/c.md': '# C\n' };
  for (const order of [['/u/ada/a.md', '/u/ada/notes/work/deep/b.md'], ['/u/ada/notes/work/deep/b.md', '/u/ada/a.md']]) {
    const said: string[] = [];
    const h = await held(files, { walkBudget: 2, notify: ({ text }) => said.push(text) });
    Object.assign(h.shell, { configPaths: async () => home });
    await h.open(...order);
    assert.match(said.join(' '), /too large to index in full/);
    assert.deepEqual(h.listed(), Object.keys(files).sort(), order.join(' then '));
    h.stop();
  }
});

test('an inner folder opened while the outer one is still being listed does not wait for it', async () => {
  const h = await held(NOTES);
  const readDir = h.shell.readDir;
  let go = (): void => {};
  const gate = new Promise<void>((r) => (go = r));
  let stuck = false;
  h.shell.readDir = async (dir) => {
    if (dir === '/n/other') {
      stuck = true;
      await gate;
    }
    return readDir(dir);
  };
  const outer = h.index.ensureFor('/n/a.md');
  while (!stuck) await new Promise((r) => setTimeout(r, 1));
  await h.index.ensureFor('/n/sub/b.md');
  assert.deepEqual(h.listed(), ['/n/sub/b.md', '/n/sub/deep/c.md']);
  go();
  await outer;
  await h.rest();
  assert.deepEqual(h.listed(), all);
  h.stop();
});

test('a repository in a folder without one, and a place inside a repository', async () => {
  const repo = { ...NOTES, '/n/sub/.git/HEAD': 'ref\n' };
  const h = await held(repo);
  await h.open('/n/sub/deep/c.md', '/n/a.md');
  assert.deepEqual(h.rootOf('/n/sub/deep/c.md'), ['/n/sub']);
  assert.deepEqual(h.listed(), all);
  h.stop();
  const inside = await held({ ...NOTES, '/n/.git/HEAD': 'ref\n' });
  await inside.open('/n/sub/b.md');
  assert.deepEqual(inside.index.roots(), ['/n']);
  await inside.index.ensureRoot('/n/sub', { watch: true });
  await inside.rest();
  assert.deepEqual(inside.listed(), all);
  assert.deepEqual(inside.rootOf('/n/sub/b.md'), ['/n/sub']);
  inside.stop();
});

test('three folders deep, in every order: once each, under the nearest', async () => {
  const [a, b, c] = ['/n/a.md', '/n/sub/b.md', '/n/sub/deep/c.md'] as const;
  for (const order of [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]]) {
    const h = await held(NOTES);
    await h.open(...order);
    const at = order.join(' ');
    assert.deepEqual(h.listed(), all, at);
    assert.deepEqual([a, b, c].map((p) => h.rootOf(p)), [['/n'], ['/n/sub'], ['/n/sub/deep']], at);
    assert.equal(h.heads(c), 1, `read once in ${at}`);
    h.stop();
  }
});

test('recent folders one inside the other read each file once between them at a start', async () => {
  const h = await held(NOTES);
  await h.index.ensureRoot('/n', { recent: true });
  await h.index.ensureRoot('/n/sub', { recent: true });
  await h.rest();
  for (const path of all) assert.equal(h.heads(path), 1, path);
  assert.deepEqual(h.listed(), all);
  h.stop();
});

test('each folder holds what it would hold alone, whatever is ignored or denied', async () => {
  const files: Files = {
    ...NOTES,
    '/n/.ignore': '*.tmp\n!keep.tmp\n/top.md\n',
    '/n/top.md': '# T\n',
    '/n/sub/top.md': '# T\n',
    '/n/sub/.gitignore': 'cache/\n*.log\n!deep/ok.log\n',
    '/n/sub/cache/k.md': '# K\n',
    '/n/sub/x.log': 'x\n',
    '/n/sub/deep/ok.log': 'ok\n',
    '/n/sub/deep/.gitignore': 'no.md\n',
    '/n/sub/deep/no.md': '# No\n',
    '/n/sub/deep/keep.tmp': 'k\n',
    '/n/sub/deep/drop.tmp': 'd\n',
    '/n/sub/node_modules/p/i.js': '1\n',
    '/n/sub/private/p.md': '# P\n',
    '/n/sub/script': '#!/bin/sh\n',
    '/n/sub/réunion/é.md': '# É\n',
  };
  for (const deny of [undefined, "['private']", "['/deep']", "['sub/private/**']"]) {
    const alone = async (path: string) => {
      const h = await held(files, { deny });
      await h.open(path);
      h.stop();
      return h.index.entries();
    };
    const byPath = (entries: Awaited<ReturnType<typeof alone>>) => [...entries].sort((x, y) => (x.path < y.path ? -1 : 1));
    const outer = await alone('/n/a.md');
    assert.equal(outer.some((e) => e.path === '/n/sub/private/p.md'), deny === undefined || deny === "['/deep']", `${deny}: the glob is in force`);
    const inner = await alone('/n/sub/b.md');
    for (const order of [['/n/a.md', '/n/sub/b.md'], ['/n/sub/b.md', '/n/a.md']]) {
      const h = await held(files, { deny });
      await h.open(...order);
      const at = `${deny ?? 'no deny glob'}, ${order.join(' then ')}`;
      const names = new Set([...outer, ...inner].map((e) => e.path));
      assert.deepEqual(h.listed(), [...names].sort(), at);
      h.index.dropRoot('/n/sub');
      assert.deepEqual(byPath(h.index.entries()), byPath(outer), `${at}: the outer folder's own`);
      await h.index.ensureRoot('/n/sub', { watch: true });
      h.index.dropRoot('/n');
      assert.deepEqual(byPath(h.index.entries()), byPath(inner), `${at}: the inner folder's own`);
      h.stop();
    }
  }
});

test('one folder in two cases of a Windows path is one root, and a file in both is listed once', async () => {
  const base = createMemoryShell({});
  const listing: Record<string, readonly [string, boolean][]> = {
    'c:/notes': [['C:/Notes/a.md', false], ['C:/Notes/Sub', true]],
    'c:/notes/sub': [['C:/Notes/Sub/b.md', false]],
  };
  const shell = Object.assign(Object.create(base) as typeof base, {
    // A share that will not say how its folders are written.
    realPath: async () => {
      throw new Error('io');
    },
    hasGitMarker: () => false,
    readDir: async (dir: string) => (listing[dir.toLowerCase()] ?? []).map(([path, isDir]) => ({ path, isDir, size: 1, mtimeMs: 1 })),
    readHead: async () => new Uint8Array(),
  });
  const index = createIndexService(shell);
  await index.ensureRoot('C:\\Notes');
  await index.ensureRoot('c:/notes/');
  await index.settled();
  assert.deepEqual(index.roots(), ['C:/Notes']);
  await index.ensureRoot('c:/notes/sub');
  await index.settled();
  assert.deepEqual(index.entries().map((e) => e.path).sort(), ['C:/Notes/Sub/b.md', 'C:/Notes/a.md']);
});

test('an inner folder opened through a link is under the outer one', async () => {
  const h = await held({ ...NOTES, '/w/.keep': '' });
  h.shell.link('/w/short', '/n/sub');
  await h.open('/n/a.md', '/w/short/b.md');
  assert.deepEqual([...h.index.roots()].sort(), ['/n', '/n/sub']);
  assert.deepEqual(h.listed(), all);
  h.stop();
});
