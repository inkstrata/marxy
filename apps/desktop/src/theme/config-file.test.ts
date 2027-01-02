// config.toml while Marxy runs, over a shell of one file: whose write is news and whose is not, a file caught half saved, and
// an edit that a write of Marxy's own was made over.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createConfigFile } from './config-file.ts';
import { resetReaderKey, writeReaderKey } from './reader-config.ts';
import { createSettingsFolder } from './settings-folder.ts';

const enc = new TextEncoder();
const dec = new TextDecoder();
const settle = async (): Promise<void> => {
  for (let i = 0; i < 40; i += 1) await Promise.resolve();
};

function rig(text: string) {
  let file: string | Error | null = text;
  const sizes: number[] = [];
  const news: string[] = [];
  const said: string[] = [];
  const read = async (): Promise<Uint8Array> => {
    if (file === null) throw Object.assign(new Error('not found'), { code: 'not-found' });
    if (typeof file !== 'string') throw file;
    return enc.encode(file);
  };
  const shell = {
    can: { ownFolder: true },
    configPaths: async () => ({ config: '/cfg/config.toml', data: '/data' }),
    readFile: read,
    writeFileAtomic: async (_path: string, bytes: Uint8Array) => {
      file = dec.decode(bytes);
    },
  };
  const config = createConfigFile({ shell: shell as never, views: () => [], applyValues: (c) => void sizes.push(c.size), startTheme: async () => {}, say: (n) => said.push(n.text) });
  config.began({ path: '/cfg/config.toml', bytes: enc.encode(text) } as never);
  config.onChange((now, outside) => news.push(`${outside ? 'outside' : 'own'}: ${dec.decode(now.inForce).trim()}${now.trouble === null ? '' : ' (does not read)'}`));
  return { shell, config, sizes, news, said, set: (next: string | Error | null) => (file = next), text: () => file };
}

test('an edit by another program is taken and applied once; a look that finds what is known says nothing', async () => {
  const r = rig('size = 20\n');
  await r.config.look();
  assert.deepEqual([r.news, r.sizes], [[], []]);
  r.set('size = 28\n');
  await r.config.look();
  await r.config.look();
  assert.deepEqual([r.news, r.sizes], [['outside: size = 28'], [28]]);
  r.config.stop();
});

test('a line an editor adds that asks for Lockdown turns it on as the file is taken, and one taken away turns nothing off', async () => {
  const r = rig('size = 20\n');
  let asked = 0;
  const lockdown: { why: 'set' | null } = { why: null };
  Object.assign(r.shell, { lockdown, lockDown: async () => void ((asked += 1), (lockdown.why = 'set')) });
  r.set('size = 20\nlockdown = true\n');
  await r.config.look();
  assert.deepEqual([asked, lockdown.why], [1, 'set']);
  r.set('size = 20\n');
  await r.config.look();
  assert.deepEqual([asked, lockdown.why], [1, 'set']);
  r.config.stop();
});

test('Marxy\'s own write is told as its own, and the look the watch asks for after it finds nothing new', async () => {
  const r = rig('size = 20\n');
  await writeReaderKey(r.shell as never, 'size', '24');
  await r.config.look();
  assert.deepEqual([r.text(), r.news, r.sizes], ['size = 24\n', ['own: size = 24'], []]);
  r.config.stop();
});

test('an edit that Marxy\'s own write was made over, before any look, is taken with it', async () => {
  const r = rig('size = 20\n');
  r.set('column = "left"\nsize = 20\n');
  await writeReaderKey(r.shell as never, 'size', '24');
  assert.deepEqual([r.news, r.sizes], [['outside: column = "left"\nsize = 24'], [24]]);
  r.config.stop();
});

test('a file half saved, emptied, gone or held shut is looked at again before it counts; one that stays so leaves the settings in force', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const half of ['', null, 'size = [', Object.assign(new Error('busy'), { code: 'io' })] as const) {
    const r = rig('size = 26\n');
    r.set(half);
    await r.config.look();
    assert.deepEqual(r.news, [], 'an editor may be in the middle of its save');
    r.set('size = 27\n');
    t.mock.timers.tick(400);
    await settle();
    assert.deepEqual([r.news, r.sizes], [['outside: size = 27'], [27]]);
    r.config.stop();
  }
  const r = rig('size = 26\n');
  r.set('size = [');
  await r.config.look();
  t.mock.timers.tick(400);
  await settle();
  assert.deepEqual([r.news, r.sizes, r.said.length], [['outside: size = 26 (does not read)'], [], 1]);
  assert.match(r.said[0]!, /^config\.toml cannot be read \(it is not valid TOML/);
  r.set('size = 27\n');
  await r.config.look();
  assert.deepEqual([r.news.at(-1), r.sizes], ['outside: size = 27', [27]]);
  // A file emptied, or taken away, and left so: every setting is at its default, and that is said.
  r.set(null);
  await r.config.look();
  t.mock.timers.tick(400);
  await settle();
  assert.deepEqual([r.news.at(-1), r.sizes, r.config.now().exists], ['outside: ', [27, 20], false]);
  assert.equal(r.said.at(-1), 'config.toml is gone · every setting is at its default');
  r.config.stop();
  const e = rig('size = 26\n');
  e.set('');
  await e.config.look();
  assert.deepEqual([e.sizes, e.said], [[], []]);
  t.mock.timers.tick(400);
  await settle();
  assert.deepEqual([e.sizes, e.said], [[20], ['config.toml is empty · every setting is at its default']]);
  e.config.stop();
  // Marxy's own last reset leaves it empty too, and has nothing to say.
  const own = rig('size = 26\n');
  await resetReaderKey(own.shell as never, 'size');
  await own.config.look();
  assert.deepEqual([own.text(), own.said], ['', []]);
  own.config.stop();
  // The next start finds it empty, and the first look at it says nothing either.
  const later = rig('');
  await later.config.look();
  t.mock.timers.tick(400);
  await settle();
  assert.deepEqual([later.said, later.config.now().exists], [[], true]);
  later.config.stop();
});

test('the settings folder is watched once with its looks, each file\'s word goes to who reads it, and a burst is one', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const heard: string[] = [];
  const watched: string[] = [];
  const closed: string[] = [];
  let emit: (path: string) => void = () => {};
  let wrote: (path: string) => void = () => {};
  let looks = false;
  const shell = {
    can: { ownFolder: true },
    onWritten: (cb: (path: string) => void) => {
      wrote = cb;
      return () => {};
    },
    configPaths: async () => ({ config: 'C:\\Users\\ada\\marxy\\config.toml', data: '' }),
    watch: async (root: string, cb: (events: readonly { kind: string; path: string }[]) => void) => {
      if (root.endsWith('/looks') && !looks) throw new Error('no such folder');
      watched.push(root);
      emit = (path) => cb([{ kind: 'modified', path }]);
      return { close: () => void closed.push(root) };
    },
  };
  const folder = createSettingsFolder(shell as never);
  folder.hear('config', () => heard.push('config'));
  const off = folder.hear('looks', () => heard.push('looks'));
  await folder.follow();
  await folder.follow();
  assert.deepEqual(watched, ['C:/Users/ada/marxy']);
  const say = (...paths: string[]): string[] => {
    heard.length = 0;
    for (const p of paths) emit(p);
    t.mock.timers.tick(100);
    return [...heard];
  };
  assert.deepEqual(say('c:/users/ada/marxy/CONFIG.toml', 'C:\\Users\\ada\\marxy\\config.toml'), ['config']);
  assert.deepEqual(say('C:/Users/ada/marxy/look.toml', 'C:/Users/ada/marxy/looks/mine.look.toml'), ['looks']);
  assert.deepEqual(say('C:/Users/ada/marxy/collection.toml', 'C:/Users/ada/marxy/looks/notes.txt', 'C:/Users/ada/marxy/config.toml.tmp'), []);
  // The first look saved makes the folder: Marxy's own write there is when it can be watched.
  looks = true;
  wrote('C:/Users/ada/marxy/looks/mine.look.toml');
  await settle();
  assert.deepEqual(watched, ['C:/Users/ada/marxy', 'C:/Users/ada/marxy/looks']);
  off();
  assert.deepEqual(say('C:/Users/ada/marxy/look.toml'), []);
  folder.stop();
  assert.deepEqual(closed, watched);
});
