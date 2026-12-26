// look.toml and the reader's own looks: a file that is there but cannot be read (or a look file that does not parse) is
// never written over with the defaults. Node only; the store is module state, so the tests run in order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merged, saveAs, setLean, tweak, type Rule } from '@marxy/theme';
import { flushLooks, loadLooks, lookFilesChanged, looksOn, lookState, setLookState } from './store.ts';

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

const OK = 'on = true\nlook = "book"\nmode = "day"\nlean = false\n';

test('a look.toml edited by hand while Marxy runs is taken: it stands to the letter, and the next change is over what it says', async () => {
  const f = fakeShell({ '/cfg/look.toml': OK });
  await loadLooks(f.shell as never, f.say);
  const edited = `${OK}# my note\n[tweaks.book.type]\nsize = 25\n`;
  f.files['/cfg/look.toml'] = edited;
  await lookFilesChanged();
  assert.equal(merged(lookState(), 'book').size, 25);
  assert.equal(f.files['/cfg/look.toml'], edited);
  // An edit nothing has told of, found by the write: the size is the file's, and the reader's own change is kept beside it.
  f.files['/cfg/look.toml'] = edited.replace('25', '26');
  setLookState(setLean(lookState(), true));
  await flushLooks();
  assert.deepEqual([merged(lookState(), 'book').size, lookState().lean], [26, true]);
  assert.match(String(f.files['/cfg/look.toml']), /lean = true[^]*size = 26/);
  // A dial moved and an edit of another value of the same look: both are kept.
  setLookState(tweak(lookState(), 'measure', 71, 'book'));
  f.files['/cfg/look.toml'] = f.files['/cfg/look.toml']!.replace('size = 26', 'size = 28');
  await lookFilesChanged();
  await flushLooks();
  assert.deepEqual([merged(lookState(), 'book').size, merged(lookState(), 'book').measure], [28, 71]);
  assert.match(String(f.files['/cfg/look.toml']), /size = 28[^]*measure = 71/);
  assert.deepEqual(f.said, []);
});

test('an edit found by a write that has nothing else to say leaves the file as it was written', async () => {
  const f = fakeShell({ '/cfg/look.toml': OK });
  await loadLooks(f.shell as never, f.say);
  f.files['/cfg/look.toml'] = `${OK}# my note\n`;
  setLookState(lookState());
  await flushLooks();
  assert.deepEqual([f.writes, f.files['/cfg/look.toml'], f.said], [[], `${OK}# my note\n`, []]);
});

test('an edit that puts back what the last write replaced is an edit, though something changed here while that write was under way', async () => {
  const f = fakeShell({ '/cfg/look.toml': `${OK}[tweaks.book.type]\nsize = 20\n` });
  await loadLooks(f.shell as never, f.say);
  const before = f.files['/cfg/look.toml']!;
  const write = f.shell.writeFileAtomic;
  f.shell.writeFileAtomic = async (path, bytes) => {
    setLookState(tweak(lookState(), 'measure', 71, 'book'));
    f.shell.writeFileAtomic = write;
    await write(path, bytes);
  };
  setLookState(tweak(lookState(), 'size', 28, 'book'));
  await flushLooks();
  assert.match(String(f.files['/cfg/look.toml']), /size = 28/);
  f.files['/cfg/look.toml'] = before;
  await lookFilesChanged();
  await flushLooks();
  assert.deepEqual([merged(lookState(), 'book').size, merged(lookState(), 'book').measure], [20, 71]);
  assert.match(String(f.files['/cfg/look.toml']), /size = 20[^]*measure = 71/);
});

test('a look.toml written beside a look of the reader\'s own that was not is known for what it holds', async () => {
  const own = '/cfg/looks/mine-night.look.toml';
  const f = fakeShell({ '/cfg/look.toml': `${OK}[tweaks.book.type]\nsize = 20\n`, [own]: 'name = "Mine"\n[type]\nsize = 21\n' });
  await loadLooks(f.shell as never, f.say);
  const before = f.files['/cfg/look.toml']!;
  // The own look is edited after the files were looked at, as its write comes: that write alone is refused.
  let reads = 0;
  const read = f.shell.readFile;
  f.shell.readFile = async (path) => {
    if (path === own && ++reads === 2) f.files[own] = 'name = "Mine"\n[type]\nsize = 23\n';
    return read(path);
  };
  setLookState(tweak({ ...lookState(), mine: lookState().mine.map((m) => ({ ...m, size: 25 })) }, 'size', 28, 'book'), { mine: 'mine-night' });
  await flushLooks();
  assert.match(String(f.files['/cfg/look.toml']), /size = 28/);
  f.files['/cfg/look.toml'] = before;
  await lookFilesChanged();
  await flushLooks();
  assert.deepEqual([merged(lookState(), 'book').size, merged(lookState(), 'mine-night').size], [20, 23]);
  assert.match(String(f.files['/cfg/look.toml']), /size = 20/);
  assert.match(String(f.files[own]), /size = 23/);
});

test('a look.toml emptied and left so leaves the looks on or off as they were, is said once and is not written over; one taken away is a new state, and said', async () => {
  for (const on of [true, false]) {
    const f = fakeShell({ '/cfg/look.toml': `on = ${on}\nlook = "book"\n[tweaks.book.type]\nsize = 25\n` });
    await loadLooks(f.shell as never, f.say);
    f.files['/cfg/look.toml'] = '';
    await lookFilesChanged('again');
    await lookFilesChanged('again');
    assert.deepEqual([looksOn(), lookState().id, merged(lookState(), 'book').size], [on, 'book', 25]);
    assert.equal(f.said.length, 1);
    assert.match(f.said[0]!, /look\.toml could not be read · it is empty · the look as it was last read stands/);
    setLookState(setLean(lookState(), true), { on });
    await flushLooks();
    assert.deepEqual([f.writes, f.files['/cfg/look.toml']], [[], '']);
    delete f.files['/cfg/look.toml'];
    await lookFilesChanged('again');
    assert.deepEqual([looksOn(), merged(lookState(), 'book').size, lookState().lean], [false, 21, true], 'what was changed here since stands');
    assert.match(f.said[1]!, /look\.toml is gone · the looks are as new/);
    await flushLooks();
  }
});

test('a look of the reader\'s own emptied keeps what it last said', async () => {
  const own = '/cfg/looks/mine-night.look.toml';
  const f = fakeShell({ '/cfg/look.toml': 'on = true\nlook = "mine-night"\n', [own]: 'name = "Mine"\n[type]\nsize = 23\n' });
  await loadLooks(f.shell as never, f.say);
  f.files[own] = '';
  await lookFilesChanged('again');
  assert.deepEqual([lookState().id, merged(lookState(), 'mine-night').size, f.said.length], ['mine-night', 23, 1]);
  assert.match(f.said[0]!, /mine-night\.look\.toml could not be read · it is empty/);
});

test('rules put in another order by hand keep it when something changed here is still to be written', async () => {
  const rule = (id: string): string => `[[rule]]\nid = "${id}"\nlabel = "${id}"\nwhen = { path = "${id}/" }\nset = { look = "book" }\n`;
  const f = fakeShell({ '/cfg/look.toml': `${OK}${rule('a')}${rule('b')}` });
  await loadLooks(f.shell as never, f.say);
  setLookState(setLean(lookState(), true));
  f.files['/cfg/look.toml'] = `${OK}${rule('b')}${rule('new')}${rule('a')}`;
  await flushLooks();
  const order = (rules: readonly Rule[]): string[] => rules.map((r) => r.id);
  assert.deepEqual([order(lookState().userRules), lookState().lean], [['b', 'new', 'a'], true]);
  assert.deepEqual([...String(f.files['/cfg/look.toml']).matchAll(/^id = "(.*)"/gm)].map((m) => m[1]), ['b', 'new', 'a']);
});

test('a look.toml half written, or gone for a moment, leaves the look as it was; one that stays broken is said once and never written over', async (t) => {
  const f = fakeShell({ '/cfg/look.toml': `${OK}[tweaks.book.type]\nsize = 25\n` });
  await loadLooks(f.shell as never, f.say);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const looks = () => [looksOn(), lookState().id, merged(lookState(), 'book').size];
  for (const half of ['', undefined, 'on = tr']) {
    if (half === undefined) delete f.files['/cfg/look.toml'];
    else f.files['/cfg/look.toml'] = half;
    await lookFilesChanged();
    assert.deepEqual(looks(), [true, 'book', 25], `${half}`);
  }
  assert.deepEqual(f.said, [], 'an editor may be in the middle of its save');
  t.mock.timers.tick(400);
  await lookFilesChanged('again');
  assert.deepEqual(looks(), [true, 'book', 25]);
  setLookState(setLean(lookState(), true));
  await flushLooks();
  await lookFilesChanged();
  assert.deepEqual([f.writes, f.files['/cfg/look.toml'], f.said.length], [[], 'on = tr', 1], JSON.stringify(f.said));
  // Mended: read at once, with what was changed here meanwhile.
  f.files['/cfg/look.toml'] = `${OK}[tweaks.book.type]\nsize = 27\n`;
  await lookFilesChanged();
  assert.deepEqual([...looks(), lookState().lean], [true, 'book', 27, true]);
  await flushLooks();
  assert.match(String(f.files['/cfg/look.toml']), /lean = true[^]*size = 27/);
});

test('a look of the reader\'s own edited by hand is taken, and one that no longer parses keeps what it last said', async () => {
  const own = '/cfg/looks/mine-night.look.toml';
  const f = fakeShell({ '/cfg/look.toml': 'on = true\nlook = "mine-night"\n', [own]: 'name = "Mine"\n[type]\nsize = 21\n' });
  await loadLooks(f.shell as never, f.say);
  f.files[own] = 'name = "Mine"\n[type]\nsize = 23\n';
  await lookFilesChanged();
  assert.equal(merged(lookState(), 'mine-night').size, 23);
  f.files[own] = 'name = "Mine\n';
  await lookFilesChanged('again');
  assert.deepEqual([lookState().id, merged(lookState(), 'mine-night').size], ['mine-night', 23]);
  assert.match(f.said.join(), /looks\/mine-night\.look\.toml could not be read .* the look as it was last read stands/);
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
