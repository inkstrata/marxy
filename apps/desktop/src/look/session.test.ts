// Look's session on its own: the dials' live change and its commit, the first change and its notice, which look the dials
// change, and Revert. Node only; the store is module state, so the tests run in order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merged, setLook, type LookContext } from '@marxy/theme';
import { createLookSession, COMMIT_MS } from './session.ts';
import { loadLooks, lookState, looksOn, } from './store.ts';

// A document with the one attribute and style read the session reads; no theme name is set, so Ink (a theme look) stands in.
const root = { getAttribute: () => 'dark' };
Object.assign(globalThis, {
  document: { documentElement: root },
  getComputedStyle: () => ({ getPropertyValue: () => '#000' }),
  window: { matchMedia: () => ({ matches: false }) },
});
(globalThis as { document: { defaultView?: unknown } }).document.defaultView = { matchMedia: () => ({ matches: false }) };

const enc = new TextEncoder();
const shell = (files: Record<string, string>) => ({
  can: { ownFolder: true },
  configPaths: async () => ({ config: '/cfg/config.toml', data: '/data' }),
  readDir: async () => [],
  readFile: async (p: string) => {
    if (files[p] === undefined) throw Object.assign(new Error('not found'), { code: 'not-found' });
    return enc.encode(files[p]!);
  },
  writeFileAtomic: async () => undefined,
});

const ctx = (path: string): LookContext => ({ systemDark: false, hour: 12, more: false, kind: 'article', path, width: 900 });
const never = () => undefined;

test('the looks off: a dial shows at once and reaches the store 250 ms later, and the first change is said once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await loadLooks(shell({}) as never, never);
  assert.equal(looksOn(), false);
  let painted = 0;
  let told = 0;
  const s = createLookSession({ path: '', changed: () => painted++, firstChange: () => told++ });
  const id = s.editId(ctx(''));
  s.set('size', 21, id);
  s.set('size', 22, id);
  assert.equal(painted, 2);
  assert.equal(merged(s.state(), id).size, 22, 'the live change is laid over the state');
  assert.notEqual(merged(lookState(), id).size, 22, 'and is not in the store yet');
  t.mock.timers.tick(COMMIT_MS - 1);
  assert.equal(looksOn(), false);
  t.mock.timers.tick(1);
  assert.equal(looksOn(), true, 'the first change turns the looks on');
  assert.equal(merged(lookState(), id).size, 22);
  assert.equal(told, 1);
  s.set('size', 23, id);
  s.commit();
  assert.equal(merged(lookState(), id).size, 23);
  assert.equal(told, 1, 'said once');
  s.close();
});

test('the first dial moved while the theme paints the page keeps a size the reader gave the look before', async () => {
  await loadLooks(shell({ '/cfg/look.toml': 'on = false\nlook = "ink"\n[tweaks.ink.type]\nsize = 30\n' }) as never, never);
  const s = createLookSession({ path: '', changed: never });
  s.set('lead', 1.8, s.editId(ctx('')));
  s.commit();
  assert.deepEqual([looksOn(), lookState().tweaks.ink], [true, { size: 30, lead: 1.8 }]);
  s.close();
});

test('the dials change the look the focused page\'s rule gives, else the look in use', async () => {
  await loadLooks(shell({ '/cfg/look.toml': 'on = true\nlook = "ink"\n' }) as never, never);
  const s = createLookSession({ path: '', changed: never });
  const state = lookState();
  assert.equal(looksOn(), true);
  const plain = s.editId(ctx('/notes/a.md'));
  assert.equal(plain, state.id);
  // The built-in rule that gives reading/ the look Book: the dials change Book there, and the window's look elsewhere.
  assert.equal(s.editId(ctx('/home/me/reading/essay.md')), 'book');
  assert.equal(s.editId(ctx('/home/me/other/essay.md')), state.id);
  s.close();
});

test('Revert puts the looks back as they were found, and keeps a look saved since', async () => {
  await loadLooks(shell({ '/cfg/look.toml': 'on = true\nlook = "ink"\n' }) as never, never);
  const found = lookState();
  const s = createLookSession({ path: '', changed: never });
  const id = s.editId(ctx(''));
  const size = merged(found, id).size;
  s.set('size', size + 4, id);
  s.commit();
  s.apply(setLook(lookState(), 'paper'));
  assert.equal(lookState().id, 'paper');
  assert.equal(merged(lookState(), id).size, size + 4);
  s.set('size', size + 6, id);
  s.revert();
  assert.equal(lookState().id, found.id);
  assert.equal(merged(lookState(), id).size, size, 'the dial is back, and the unfinished live change is gone');
  assert.equal(merged(s.state(), id).size, size);
  assert.equal(looksOn(), true);
  assert.deepEqual(s.found().tweaks, found.tweaks[id] ?? {});
  s.close();
});

test('a look chosen turns the looks on in its own appearance, said once; what a view shows is not taken for the scheme on screen', async () => {
  await loadLooks(shell({}) as never, never);
  let told = 0;
  let worn: 'day' | 'night' | null = null;
  const s = createLookSession({ path: '', changed: never, firstChange: () => told++, worn: () => worn });
  assert.equal(s.moved(), false);
  const screen = s.onScreen();
  worn = screen === 'night' ? 'day' : 'night';
  assert.equal(s.onScreen(), worn, 'while the window is only seen in another scheme, the one it wears is what counts');
  worn = null;
  s.choose({ ...setLook(lookState(), 'book'), mode: 'day' });
  assert.deepEqual([looksOn(), lookState().id, lookState().mode, told], [true, 'book', 'day', 1]);
  s.choose({ ...setLook(lookState(), 'ink'), mode: 'night' });
  assert.equal(told, 1);
  assert.equal(s.moved(), true);
  s.revert();
  assert.equal(looksOn(), false, 'back to the theme');
  assert.equal(s.moved(), false);
  s.close();
});
