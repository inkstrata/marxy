// look.toml and the reader's own looks: a file that is there but cannot be read (or a look file that does not parse) is
// never written over with the defaults. Node only; the store is module state, so the tests run in order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveAs } from '@marxy/theme';
import { flushLooks, loadLooks, lookState, setLookState } from './store.ts';

const enc = new TextEncoder();

function fakeShell(files: Record<string, string | Error>) {
  const writes: string[] = [];
  const said: string[] = [];
  const shell = {
    can: { ownFolder: true },
    configPaths: async () => ({ config: '/cfg/config.toml', data: '/data' }),
    readDir: async (dir: string) =>
      Object.keys(files)
        .filter((p) => p.startsWith(`${dir}/`))
        .map((path) => ({ path, isDir: false, size: 1, mtimeMs: 0 })),
    readFile: async (path: string) => {
      const f = files[path];
      if (f === undefined) throw Object.assign(new Error(`${path}: not found`), { code: 'not-found' });
      if (f instanceof Error) throw f;
      return enc.encode(f);
    },
    writeFileAtomic: async (path: string, bytes: Uint8Array) => {
      writes.push(path);
      files[path] = new TextDecoder().decode(bytes);
    },
  };
  return { shell, files, writes, said, say: (n: { text: string }) => said.push(n.text) };
}

const locked = () => Object.assign(new Error('/cfg/look.toml: used by another process (os error 32)'), { code: 'io' });

test('a look.toml that cannot be read is not written over, and that is said once', async () => {
  const f = fakeShell({ '/cfg/look.toml': locked() });
  await loadLooks(f.shell as never, f.say);
  setLookState(lookState());
  await flushLooks();
  assert.deepEqual(f.writes, []);
  assert.equal(f.said.length, 1, JSON.stringify(f.said));
  assert.match(f.said[0]!, /look\.toml could not be read · .*another process/);
});

test('a look.toml that names an own look whose file does not parse is not written over', async () => {
  const text = 'on = true\nlook = "mine-night"\n\n[tweaks.mine-night]\nsize = 19\n';
  const f = fakeShell({ '/cfg/look.toml': text, '/cfg/looks/mine-night.look.toml': 'name = "Mine at night\n' });
  await loadLooks(f.shell as never, f.say);
  setLookState(lookState());
  await flushLooks();
  assert.deepEqual(f.writes, []);
  assert.equal(f.said.length, 1, JSON.stringify(f.said));
  assert.match(f.said[0]!, /mine-night\.look\.toml could not be read/);
});

test('a missing look.toml is a new state and is written; a broken look file it does not name stops nothing', async () => {
  const f = fakeShell({ '/cfg/looks/other.look.toml': 'name = "broken\n' });
  await loadLooks(f.shell as never, f.say);
  setLookState(lookState());
  await flushLooks();
  assert.deepEqual(f.writes, ['/cfg/look.toml']);
  assert.deepEqual(f.said, []);
});

test('a refused write names the file that failed, with the reason it was given', async () => {
  const text = 'on = true\nlook = "mine-night"\n';
  const f = fakeShell({ '/cfg/look.toml': text, '/cfg/looks/mine-night.look.toml': 'name = "Mine at night"\n' });
  await loadLooks(f.shell as never, f.say);
  const real = f.shell.writeFileAtomic;
  f.shell.writeFileAtomic = async (path: string, bytes: Uint8Array) => {
    if (path.includes('/looks/')) throw Object.assign(new Error(`${path}: changed on disk since it was opened; refusing to overwrite`), { code: 'changed' });
    return real(path, bytes);
  };
  setLookState({ ...lookState(), mine: [{ ...(lookState().mine[0] ?? ({ id: 'mine-night', name: 'Mine at night' } as never)) }] }, { mine: 'mine-night' });
  await flushLooks();
  const bad = f.said.filter((t) => /could not be written/.test(t));
  assert.equal(bad.length, 1, JSON.stringify(f.said));
  assert.match(bad[0]!, /^looks\/mine-night\.look\.toml could not be written · .*changed on disk/);
});

test('a look.toml edited by hand while Marxy runs is not written over, and that is said once', async () => {
  const f = fakeShell({ '/cfg/look.toml': 'on = true\nlook = "book"\nmode = "day"\nlean = false\n' });
  await loadLooks(f.shell as never, f.say);
  const edited = 'on = true\nlook = "book"\nmode = "day"\nlean = false\n# my note\n';
  f.files['/cfg/look.toml'] = edited;
  setLookState(lookState());
  await flushLooks();
  setLookState(lookState());
  await flushLooks();
  assert.deepEqual(f.writes, []);
  assert.equal(f.files['/cfg/look.toml'], edited);
  assert.equal(f.said.length, 1, JSON.stringify(f.said));
  assert.match(f.said[0]!, /look\.toml was changed outside Marxy/);
});

test('a look.toml Marxy last wrote is written again without a word', async () => {
  const f = fakeShell({ '/cfg/look.toml': 'on = true\nlook = "book"\nmode = "day"\nlean = false\n' });
  await loadLooks(f.shell as never, f.say);
  setLookState(lookState());
  await flushLooks();
  setLookState(lookState());
  await flushLooks();
  assert.equal(f.writes.length, 2);
  assert.deepEqual(f.said, []);
});

test('a read of look.toml that fails at write time is not called a hand edit, and nothing is written', async () => {
  const ok = 'on = true\nlook = "book"\nmode = "day"\nlean = false\n';
  const f = fakeShell({ '/cfg/look.toml': ok });
  await loadLooks(f.shell as never, f.say);
  f.files['/cfg/look.toml'] = locked();
  setLookState(lookState());
  await flushLooks();
  assert.equal(f.writes.length, 0);
  assert.equal(f.said.length, 1, JSON.stringify(f.said));
  assert.match(f.said[0]!, /could not be written/);
  assert.doesNotMatch(f.said[0]!, /changed outside Marxy/);
});

test('a second hand edit after a good write is told again', async () => {
  const ok = 'on = true\nlook = "book"\nmode = "day"\nlean = false\n';
  const f = fakeShell({ '/cfg/look.toml': ok });
  await loadLooks(f.shell as never, f.say);
  f.files['/cfg/look.toml'] = ok + '# one\n';
  setLookState(lookState());
  await flushLooks();
  f.files['/cfg/look.toml'] = ok;
  setLookState(lookState());
  await flushLooks();
  assert.equal(f.writes.length, 1);
  f.files['/cfg/look.toml'] = ok + '# two\n';
  setLookState(lookState());
  await flushLooks();
  assert.equal(f.writes.length, 1);
  assert.equal(f.said.length, 2, JSON.stringify(f.said));
});

test('an own look file made by hand since Marxy read the folder is not written over', async () => {
  const f = fakeShell({ '/cfg/look.toml': 'on = true\nlook = "book"\nmode = "day"\nlean = false\n' });
  await loadLooks(f.shell as never, f.say);
  const { state, look } = saveAs(lookState(), 'Mine');
  f.files[`/cfg/looks/${look.id}.look.toml`] = 'name = "By hand"\n';
  setLookState(state, { mine: look.id });
  await flushLooks();
  assert.equal(f.files[`/cfg/looks/${look.id}.look.toml`], 'name = "By hand"\n');
  assert.ok(f.said.some((t) => /\.look\.toml was changed outside Marxy/.test(t)), JSON.stringify(f.said));
});
