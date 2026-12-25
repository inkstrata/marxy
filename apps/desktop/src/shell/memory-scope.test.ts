// The memory shell's model of the desktop shell's scope (src-tauri/src/scope.rs), case by case as scope_tests.rs has it.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createMemoryShell } from './memory.ts';

// ASCII fixtures, as bytes: the shell's folder holds no text conversion (gate-fidelity).
const enc = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));
const tree = (): Record<string, Uint8Array> => ({
  '/r/.git/HEAD': enc('ref: refs/heads/main\n'),
  '/r/docs/a.md': enc('# a\n'),
  '/r/docs/b.md': enc('# b\n'),
  '/r/.env': enc('KEY=1\n'),
  '/out/secret.md': enc('# secret\n'),
  '/data/history.json': enc('{}'),
});
const code = async (p: Promise<unknown>): Promise<string> => p.then(() => 'ok', (e: { code?: string }) => e.code ?? 'thrown');

test('a scoped shell refuses everything the reader has not opened or chosen, and its own folders never', async () => {
  const shell = createMemoryShell(tree(), { scoped: true });
  assert.equal(await code(shell.readFile('/r/docs/a.md')), 'outside');
  assert.equal(await code(shell.readDir('/out')), 'outside');
  assert.equal(await code(shell.readFile('/data/history.json')), 'ok');
  // Unscoped (the unit tests' fake disk), everything is there.
  assert.equal(await code(createMemoryShell(tree()).readFile('/out/secret.md')), 'ok');
});

test('an opened file is read, its neighbours listed but not read, and a new name made beside it', async () => {
  const shell = createMemoryShell(tree(), { scoped: true });
  await shell.markOpened('/r/docs/a.md');
  assert.equal(await code(shell.readFile('/r/docs/a.md')), 'ok');
  assert.equal(await code(shell.readFile('/r/docs/b.md')), 'outside');
  assert.equal(await code(shell.readDir('/r/docs')), 'ok');
  assert.equal(await code(shell.stat('/')), 'ok', 'the breadcrumbs stat every folder above');
  assert.equal(await code(shell.readDir('/')), 'outside', "but list only a place or an opened file's folder");
  assert.equal(await code(shell.readHead('/r/.git/HEAD', 8)), 'ok', 'the repository probe above an opened file');
  assert.equal(await code(shell.readFile('/r/.env')), 'outside');
  assert.equal(await code(shell.writeFileNew('/r/docs/a (fork).md', enc('x'))), 'ok');
  assert.equal(await code(shell.writeFileAtomic('/r/docs/b.md', enc('x'))), 'outside');
});

test('what the repository above an opened file leaves out is read, and nothing else of it', async () => {
  const more = { '/r/.gitignore': enc('gen/\n'), '/r/.git/info/exclude': enc('mine/\n'), '/r/.git/config': enc('[core]\n'), '/r/.ignore': enc('x\n') };
  const shell = createMemoryShell({ ...tree(), ...more }, { scoped: true });
  await shell.markOpened('/r/docs/a.md');
  for (const rules of ['/r/.gitignore', '/r/.git/info/exclude']) assert.equal(await code(shell.readFile(rules)), 'ok', rules);
  for (const other of ['/r/.git/config', '/r/.ignore']) assert.equal(await code(shell.readFile(other)), 'outside', other);
});

test('a root is read whole by the commands, dot files too, but only opened files and scoped folders are served', async () => {
  const shell = createMemoryShell(tree(), { scoped: true });
  await shell.markOpened('/r', 'root');
  assert.equal(await code(shell.readHead('/r/.env', 3)), 'ok');
  assert.equal(await code(shell.writeFileAtomic('/r/docs/a.md', enc('x'))), 'outside', 'a root is read-only');
  assert.equal(await code(shell.writeFileNew('/r/new.md', enc('x'))), 'outside');
  assert.equal(await code(shell.readRange('/r/docs/a.md', 0, 2)), 'refused');
  await shell.allowAssetScope('/r');
  assert.equal(await code(shell.readRange('/r/docs/a.md', 0, 2)), 'ok');
  assert.equal(await code(shell.readRange('/r/.env', 0, 2)), 'refused', 'a dot file below a scoped folder is not served');
  assert.equal(await code(shell.readFile('/r/docs/../../out/secret.md')), 'outside');
  assert.equal(await code(shell.markOpened('/', 'root')), 'outside');
  assert.equal(await code(shell.markOpened('/nowhere', 'root')), 'outside');
});

test('a Save as name is the reader\'s to write before any file is there', async () => {
  const shell = createMemoryShell(tree(), { scoped: true });
  shell.queueSaveDialog('/out/new.md');
  assert.equal(await shell.saveDialog(), '/out/new.md');
  assert.equal(await code(shell.writeFileAtomic('/out/new.md', enc('x'))), 'ok');
  assert.equal(await code(shell.readFile('/out/secret.md')), 'outside');
});

test('a browsed folder is listed and a file directly in it read on rest; never read otherwise, written, or a file below', async () => {
  const shell = createMemoryShell(tree(), { scoped: true });
  assert.equal(await code(shell.browseDir('/r')), 'outside', 'nothing is browsed until the reader goes in');
  assert.equal(await shell.markBrowsed('/r/'), '/r');
  assert.deepEqual((await shell.browseDir('/r')).entries.map((e) => e.name), ['.env', '.git', 'docs']);
  assert.equal(await code(shell.readDir('/r')), 'ok');
  assert.deepEqual(await shell.readRest('/r/.env', 3), enc('KEY'));
  assert.equal(await code(shell.stat('/r/docs')), 'ok');
  assert.equal(await code(shell.readFile('/r/.env')), 'outside');
  assert.equal(await code(shell.readHead('/r/.env', 3)), 'outside');
  assert.equal(await code(shell.writeFileAtomic('/r/.env', enc('x'))), 'outside');
  assert.equal(await code(shell.writeFileNew('/r/new.md', enc('x'))), 'outside');
  assert.equal(await code(shell.readRest('/r/docs/a.md', 3)), 'outside', 'one folder down');
  assert.equal(await code(shell.browseDir('/r/docs')), 'outside');
  assert.equal(await code(shell.stat('/r/docs/a.md')), 'outside');
  assert.equal(await code(shell.readRange('/r/.env', 0, 2)), 'refused', 'what a document loads is not served from it');
  assert.equal(await code(shell.readRest('/r/docs', 3)), 'invalid', 'a folder is no file');
});

test('the root is browsable, a relative path, a file and a missing folder are not', async () => {
  const shell = createMemoryShell(tree(), { scoped: true });
  assert.equal(await shell.markBrowsed('/'), '/');
  assert.deepEqual((await shell.browseDir('/')).entries.map((e) => e.name), ['data', 'out', 'r']);
  assert.equal(await code(shell.readRest('/r/docs/a.md', 3)), 'outside', 'flat: nothing deep under the root');
  assert.equal(await code(shell.markOpened('/', 'root')), 'outside', 'and never a place');
  assert.equal(await code(shell.markBrowsed('r')), 'invalid');
  assert.equal(await code(shell.markBrowsed('/r/.env')), 'invalid');
  assert.equal(await code(shell.markBrowsed('/nowhere')), 'not-found');
});

test('a listing flags hidden names, links with where they lead, folders search leaves out and an entry with no access', async () => {
  const shell = createMemoryShell({ ...tree(), '/r/node_modules/x.js': enc('x'), '/r/AppData/a': enc('a'), '/r/locked/s': enc('s'), '/r/.cache/c': enc('c') }, { scoped: true });
  shell.hide('/r/AppData');
  shell.deny('/r/locked');
  shell.link('/r/up', '/out');
  shell.symlink('/r/secret.md', '/out/secret.md');
  shell.symlink('/r/gone.md', '/nowhere.md');
  await shell.markBrowsed('/r');
  const listed = await shell.browseDir('/r');
  const at = (name: string) => listed.entries.find((e) => e.name === name)!;
  assert.equal(at('.env').hidden, true);
  assert.deepEqual([at('.git').leftOut, at('.git').hidden], ['denied', true]);
  assert.equal(at('.cache').leftOut, 'dot');
  assert.equal(at('node_modules').leftOut, 'denied');
  assert.equal(at('AppData').hidden, true);
  assert.equal(at('docs').hidden, undefined);
  assert.equal(at('locked').noAccess, true);
  assert.deepEqual([at('up').link, at('up').isDir], [{ to: '/out', leads: 'folder' }, true]);
  assert.deepEqual(at('secret.md').link, { to: '/out/secret.md', leads: 'file' });
  assert.deepEqual(at('gone.md').link, { to: '/nowhere.md', leads: 'nowhere' });
  assert.equal(listed.total, listed.entries.length);
  assert.equal(await code(shell.readRest('/r/secret.md', 3)), 'outside', 'a link is judged where it leads');
  await shell.markBrowsed('/r/locked');
  assert.equal(await code(shell.browseDir('/r/locked')), 'permission');
});

test('a file kept online is flagged in the listing and refused on rest, but the ordinary open still reads it', async () => {
  const shell = createMemoryShell({ ...tree(), '/r/cloud.md': enc('# cloud\n') }, { scoped: true });
  shell.keepOnline('/r/cloud.md');
  shell.symlink('/r/via.md', '/r/cloud.md');
  await shell.markBrowsed('/r');
  const listed = await shell.browseDir('/r');
  const at = (name: string) => listed.entries.find((e) => e.name === name)!;
  assert.equal(at('cloud.md').onlineOnly, true);
  assert.equal(at('.env').onlineOnly, undefined);
  assert.equal(at('docs').onlineOnly, undefined, 'a folder is never flagged');
  assert.equal(at('via.md').onlineOnly, true, 'a link to one is flagged too');
  assert.equal(await code(shell.readRest('/r/cloud.md', 3)), 'online-only');
  assert.equal(await code(shell.readRest('/r/via.md', 3)), 'online-only', 'a link is judged where it leads');
  assert.deepEqual(await shell.readRest('/r/.env', 3), enc('KEY'));
  await shell.markOpened('/r/cloud.md');
  assert.deepEqual(await shell.readFile('/r/cloud.md'), enc('# cloud\n'), 'opening it still fetches it');
});

test('a file kept online stays so by any spelling on a case-insensitive disk, and a write or a removal ends it', async () => {
  const shell = createMemoryShell({ '/r/Cloud.md': enc('# c\n') }, { scoped: true, caseInsensitive: true });
  shell.keepOnline('/r/cloud.md');
  await shell.markBrowsed('/r');
  assert.equal((await shell.browseDir('/r')).entries[0]!.onlineOnly, true);
  await shell.markOpened('/r/Cloud.md');
  await shell.writeFileAtomic('/r/Cloud.md', enc('# d\n'));
  assert.equal((await shell.browseDir('/r')).entries[0]!.onlineOnly, undefined, 'a rewritten file is whole on disk');
});
