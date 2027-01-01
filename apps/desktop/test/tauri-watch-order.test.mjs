// The Tauri shell's watch: the `fs-watch` listener is registered before `watch_root` is
// asked for, so a tree watch that refuses (or reports a change) the moment it is up is not lost.
import { strict as assert } from 'node:assert';
import { register } from 'node:module';
import { test } from 'node:test';

register('./support/tauri-stub-hooks.mjs', import.meta.url);
globalThis.navigator ??= { platform: 'MacIntel' };
const { hooks } = await import('./support/tauri-core-stub.mjs');
const { emit } = await import('./support/tauri-event-stub.mjs');
const { shell } = await import('../src/shell/tauri.ts');

const KEY = '/tree\u0000tree';

test('a refusal emitted before watch_root returns still reaches onRefused', async () => {
  hooks.invoked.length = 0;
  hooks.watchRoot = async () => {
    // The shell's thread refuses right after the scan, before the caller has its key.
    emit('fs-watch', { key: KEY, events: [], refused: 'too many files' });
    return { key: KEY };
  };
  const refusals = [];
  const handle = await shell.watch('/tree', () => {}, { recursive: true, onRefused: (reason) => refusals.push(reason) });
  assert.deepEqual(refusals, ['too many files']);
  handle.close();
});

test('events emitted before watch_root returns are delivered, and another watch\'s are not', async () => {
  hooks.watchRoot = async () => {
    emit('fs-watch', { key: '/other', events: [{ kind: 'created', path: '/other/x.md' }] });
    emit('fs-watch', { key: KEY, events: [{ kind: 'created', path: '/tree/a.md' }] });
    return { key: KEY };
  };
  const batches = [];
  const handle = await shell.watch('/tree', (events) => batches.push(events), { recursive: true });
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(batches, [[{ kind: 'created', path: '/tree/a.md' }]]);
  handle.close();
});

test('a watch_root that fails leaves no listener behind', async () => {
  hooks.watchRoot = async () => {
    throw 'too many files';
  };
  await assert.rejects(shell.watch('/tree', () => assert.fail('no events'), { recursive: true }));
  emit('fs-watch', { key: KEY, events: [{ kind: 'created', path: '/tree/a.md' }] });
  await new Promise((r) => setTimeout(r, 40));
});

test('payloads that arrived before the key are replayed once, and the buffer does not outlive the replay', async () => {
  const received = [];
  hooks.watchRoot = async () => {
    emit('fs-watch', { key: KEY, events: [{ kind: 'created', path: '/tree/early.md' }] });
    return { key: KEY };
  };
  const handle = await shell.watch('/tree', (events) => received.push(...events), { recursive: true });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(received.length, 1);
  handle.close();
});

test('close names the watch it opened, and swallows only "not watching"', async () => {
  hooks.invoked.length = 0;
  hooks.watchRoot = async () => ({ key: KEY, id: 42 });
  const handle = await shell.watch('/tree', () => {}, { recursive: true });
  try {
    hooks.unwatchRoot = async () => {
      throw 'not watching /tree';
    };
    // The shell no longer holds this watch: nothing to report.
    await handle.close();

    hooks.unwatchRoot = async () => {
      throw '/tree: Permission denied (os error 13)';
    };
    await assert.rejects(handle.close(), (err) => err === '/tree: Permission denied (os error 13)', 'a real error stays visible');
  } finally {
    hooks.unwatchRoot = null;
  }
  const unwatch = hooks.invoked.filter((c) => c.cmd === 'unwatch_root');
  assert.deepEqual(unwatch.map((c) => c.args), [
    { root: '/tree', recursive: true, id: 42 },
    { root: '/tree', recursive: true, id: 42 },
  ]);
});

test('the config folder is given with `/`, and a hand edit in it is named as `dirname(config)` watched asked: on a share, and through a link', async () => {
  for (const [given, config, folder] of [
    ['\\\\files\\ada\\marxy\\config.toml', '//files/ada/marxy/config.toml', '\\\\?\\UNC\\files\\ada\\marxy'],
    ['C:\\Users\\ada\\marxy\\config.toml', 'C:/Users/ada/marxy/config.toml', 'D:\\Redirected\\marxy'],
    ['/home/ada/.config/marxy/config.toml', '/home/ada/.config/marxy/config.toml', '/home/ada/dotfiles/marxy'],
  ]) {
    const cut = given.includes('\\') ? '\\' : '/';
    hooks.configPaths = { config: given, data: given.slice(0, given.lastIndexOf(cut)) };
    const paths = await shell.configPaths();
    assert.deepEqual(paths, { config, data: config.slice(0, config.lastIndexOf('/')) });
    // One edit is seen before `watch_root` has answered, and one after.
    hooks.watchRoot = async () => {
      emit('fs-watch', { key: folder, events: [{ kind: 'modified', path: `${folder}${cut}config.toml` }] });
      return { key: folder, folder };
    };
    const heard = [];
    const handle = await shell.watch(paths.data, (events) => heard.push(...events));
    emit('fs-watch', { key: folder, events: [{ kind: 'renamed', path: `${folder}${cut}config.toml.tmp`, to: `${folder}${cut}config.toml` }] });
    await handle.close();
    assert.deepEqual(heard, [{ kind: 'modified', path: config }, { kind: 'renamed', path: `${config}.tmp`, to: config }]);
  }
});
