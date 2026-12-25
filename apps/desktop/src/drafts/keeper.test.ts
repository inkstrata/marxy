// The keeper over real document stores and a data folder in memory: when a draft is written, what it holds, and the only
// ways it is emptied. Nothing here writes to the reader's file but the store's own save.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocumentStore, type DocumentStore, type StoreIo } from '../document/store.ts';
import { createKeeper, type Keeper, type KeeperView } from './keeper.ts';
import { over, type Splice, type TypedText } from './patch.ts';
import { decodeDraft, sha256, type Draft } from './record.ts';
import type { Slot } from './shelf.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array): string => new TextDecoder().decode(b);
const PLAN = '/w/plan.md';
const refused = (code: string, message = code): Error => Object.assign(new Error(message), { code });

/** A pane's view, with text typed in it as splices of the store's bytes. */
class View implements KeeperView {
  shown: DocumentStore | null = null;
  text: TypedText | null = null;
  apart = false;
  store = (): DocumentStore | null => this.shown;
  typed = (of?: Uint8Array): TypedText | null => (this.text && of && this.text.over.bytes !== of ? null : (this.text ?? (this.shown && { over: this.shown.snapshot().buffer, splices: [], text: null })));
  sourceHasUnfoldedEdits = (): boolean => (this.text?.splices.length ?? 0) > 0;
  sourceHeldApart = (): boolean => this.apart;
}

function harness(files: Record<string, string> = {}, opts: { pause?: number; burst?: number; slow?: () => number } = {}) {
  /** Every call of the shell takes a while, as a disk does: what overlaps in the app overlaps here. */
  const wait = async (): Promise<void> => {
    if (opts.slow) await new Promise((r) => setTimeout(r, opts.slow!()));
  };
  const disk = new Map(Object.entries(files).map(([p, t]) => [p, enc(t)] as const));
  const state = { fail: null as null | ((path: string) => Error | null), writes: [] as string[], onWrite: null as null | ((path: string) => void | Promise<void>) };
  const write = async (path: string, bytes: Uint8Array): Promise<void> => {
    await wait();
    const e = state.fail?.(path);
    if (e) throw e;
    state.writes.push(path);
    disk.set(path, bytes.slice());
    await state.onWrite?.(path);
  };
  const shell = {
    async readDir() {
      await wait();
      return [...disk].filter(([p]) => p.startsWith('/data/')).map(([path, b]) => ({ path, size: b.length, isDir: false }));
    },
    async peekFile(path: string) {
      await wait();
      const b = disk.get(path);
      if (!b) throw refused('not-found');
      return b.slice();
    },
    async readHead(path: string) {
      return shell.peekFile(path);
    },
    async writeFileAtomic(path: string, bytes: Uint8Array, expected?: Uint8Array) {
      const there = disk.get(path);
      if (there && expected && Buffer.compare(there, expected) !== 0) throw refused('changed');
      await write(path, bytes);
    },
    async writeFileNew(path: string, bytes: Uint8Array) {
      if (disk.has(path)) throw refused('exists');
      await write(path, bytes);
    },
    configPaths: async () => ({ config: '/config/config.toml', data: '/data' }),
  };
  const told: string[] = [];
  const views = [new View(), new View()];
  const heard: (() => void)[][] = [[], []];
  const panes = views.map((view, i) => ({ view, content: { onDocumentChange: (cb: () => void) => (heard[i]!.push(cb), () => {}) } }));
  const list = [panes[0]!];
  let split: () => void = () => {};
  const start = (): Keeper =>
    createKeeper({
      shell,
      panes: { panes: list, onSplit: (cb) => (split = () => void cb(undefined as never)) },
      ready: Promise.resolve(),
      say: (text) => told.push(text),
      pauses: { pause: opts.pause ?? 5, burst: opts.burst ?? 25, ...(opts.slow && { rest: 0 }) },
    });
  const keeper = start();
  const open = (path: string, view = 0, at?: DocumentStore): DocumentStore => {
    const io: StoreIo = { writeFileAtomic: shell.writeFileAtomic, beforeSave: (bytes) => keeper.beforeSave(bytes) };
    const store = at ?? openDocumentStore(io, path, disk.get(path)!);
    if (view === 1 && list.length === 1) {
      list.push(panes[1]!);
      split();
    }
    views[view]!.shown = store;
    for (const cb of heard[view]!) cb();
    return store;
  };
  /** Text typed in a pane's Source, over what its store holds. */
  const type = (splices: Splice[], view = 0, over = views[view]!.shown!.snapshot().buffer): void => {
    views[view]!.text = { over, splices, text: null };
    keeper.typed(views[view]!);
  };
  const drafts = async (): Promise<Draft[]> => {
    const out: Draft[] = [];
    for (const [path, bytes] of [...disk].sort()) {
      if (!/^\/data\/draft-\d\d$/.test(path) || bytes.length === 0) continue;
      const read = await decodeDraft(bytes);
      assert.equal(read.result, 'ok');
      out.push((read as { draft: Draft }).draft);
    }
    return out;
  };
  /** What the only draft gives over the file it was made on. */
  const kept = async (base: string): Promise<string> => {
    const all = await drafts();
    assert.equal(all.length, 1);
    assert.equal(all[0]!.over.sha256, await sha256(enc(base)));
    return dec(over(all[0]!.places, enc(base)));
  };
  return { disk, state, shell, told, views, keeper, open, type, drafts, kept, start };
}

const until = async (what: string, test: () => boolean | Promise<boolean>): Promise<void> => {
  for (let i = 0; i < 400; i++) {
    if (await test()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  assert.fail(`never: ${what}`);
};
const put = (store: DocumentStore, start: number, end: number, text: string): Promise<boolean> =>
  store.apply({ range: { file: store.snapshot().path, start, end }, replacement: text, label: 'edit' });

test('a change is kept after the pause, and a save empties the draft; the file is written by the save alone', async () => {
  const h = harness({ [PLAN]: 'one two' });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  await until('kept', async () => (await h.drafts()).length === 1);
  assert.equal(await h.kept('one two'), 'ONE two');
  assert.equal(dec(h.disk.get(PLAN)!), 'one two');
  assert.equal((await store.save()).result, 'saved');
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
  assert.deepEqual(h.state.writes.filter((p) => !p.startsWith('/data/')), [PLAN]);
});

test('typing in Source is kept without being folded in, and undone back to the disk empties the draft', async () => {
  const h = harness({ [PLAN]: 'one two' });
  const store = h.open(PLAN);
  h.type([{ start: 7, end: 7, text: enc(' three') }]);
  await until('kept', async () => (await h.drafts()).length === 1);
  assert.equal(await h.kept('one two'), 'one two three');
  assert.equal(store.snapshot().dirty, false);
  h.type([]);
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
  await put(store, 0, 1, 'O');
  await h.keeper.flush();
  assert.equal(await h.kept('one two'), 'One two');
  await store.undo();
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
});

test('keys that never stop are written while they go on, and not on each key', async () => {
  const h = harness({ [PLAN]: 'x' }, { pause: 200, burst: 60 });
  h.open(PLAN);
  const began = performance.now();
  let keys = 0;
  while (performance.now() - began < 260) {
    h.type([{ start: 1, end: 1, text: enc('y'.repeat(++keys)) }]);
    await new Promise((r) => setTimeout(r, 2));
  }
  assert.ok(h.state.writes.length >= 1 && h.state.writes.length <= 6, `${keys} keys, ${h.state.writes.length} writes`);
});

test('a save stamps the draft with what it writes; one written after with newer typing in it carries no stamp', async () => {
  const h = harness({ [PLAN]: 'one' });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  await h.keeper.flush();
  const atWrite: Draft[][] = [];
  h.state.onWrite = async (path) => {
    if (path !== PLAN) return;
    atWrite.push(await h.drafts());
    // The reader types on while the file is written, and leaves the window.
    h.type([{ start: 3, end: 3, text: enc(' more') }]);
    await h.keeper.flush();
    atWrite.push(await h.drafts());
  };
  const base = store.snapshot().buffer;
  assert.equal((await store.save()).result, 'saved');
  assert.deepEqual(atWrite[0]![0]!.saving, { size: 3, sha256: await sha256(enc('ONE')) });
  assert.equal(atWrite[1]![0]!.saving, null);
  assert.equal(dec(over(atWrite[1]![0]!.places, enc('one'))), 'ONE more');
  assert.equal(base.bytes, store.snapshot().buffer.bytes);
  await h.keeper.flush();
  assert.equal(await h.kept('ONE'), 'ONE more');
});

test('a save begun with text typed and not folded in does not stamp the draft that holds it', async () => {
  const h = harness({ [PLAN]: 'one' });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  h.type([{ start: 3, end: 3, text: enc('!') }]);
  await h.keeper.flush();
  let during: Draft[] = [];
  h.state.onWrite = async (path) => {
    if (path === PLAN) during = await h.drafts();
  };
  await store.save();
  assert.equal(during[0]!.saving, null);
  assert.equal(dec(over(during[0]!.places, enc('one'))), 'ONE!');
});

test('a save that fails leaves the draft, and the next change takes the stamp off it', async () => {
  const h = harness({ [PLAN]: 'one' });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  await h.keeper.flush();
  h.state.fail = (path) => (path === PLAN ? refused('io', 'the disk is full') : null);
  assert.equal((await store.save()).result, 'failed');
  await h.keeper.flush();
  assert.equal(await h.kept('one'), 'ONE');
  await put(store, 3, 3, '.');
  await h.keeper.flush();
  assert.equal((await h.drafts())[0]!.saving, null);
  assert.equal(await h.kept('one'), 'ONE.');
});

test('a save refused before anything was kept: the changes are kept all the same', async () => {
  for (const code of ['io', 'changed']) {
    const h = harness({ [PLAN]: 'one' });
    const store = h.open(PLAN);
    await put(store, 0, 3, 'ONE');
    h.state.fail = (path) => (path === PLAN ? refused(code) : null);
    assert.notEqual((await store.save()).result, 'saved');
    await until(`kept after ${code}`, async () => (await h.drafts()).length === 1);
    assert.equal(await h.kept('one'), 'ONE');
    h.keeper.stop();
  }
});

test('a slow disk: a quick save leaves no draft behind it, from a change or from Source folded in', async () => {
  for (const wayOf of ['change', 'fold', 'as the pause ends']) {
    const h = harness({ [PLAN]: 'one' }, { slow: () => 5 });
    const store = h.open(PLAN);
    if (wayOf === 'fold') {
      h.type([{ start: 3, end: 3, text: enc('!') }]);
      await store.commitSource('one!');
      h.views[0]!.text = null;
    } else await put(store, 3, 3, '!');
    if (wayOf === 'as the pause ends') await new Promise((r) => setTimeout(r, 6));
    assert.equal((await store.save()).result, 'saved');
    await h.keeper.flush();
    assert.deepEqual(await h.drafts(), [], wayOf);
    h.keeper.stop();
  }
});

test('a slow disk: what is written while the file is saved carries the stamp too', async () => {
  const h = harness({ [PLAN]: 'one' }, { slow: () => 5 });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  await h.keeper.flush();
  await put(store, 3, 3, '!');
  let during: Draft[] = [];
  h.state.onWrite = async (path) => {
    if (path !== PLAN) return;
    await new Promise((r) => setTimeout(r, 60));
    during = await h.drafts();
  };
  await store.save();
  assert.deepEqual(during.map((d) => d.saving), [{ size: 4, sha256: await sha256(enc('ONE!')) }]);
});

test('thrown away as the window closes: a write or an emptying refused meanwhile does not bring it back', async () => {
  for (const calls of ['write', 'empty']) {
    const h = harness({ [PLAN]: 'one' }, { slow: () => 3 });
    const store = h.open(PLAN);
    await put(store, 0, 3, 'ONE');
    if (calls === 'empty') await h.keeper.flush();
    else await until('begun', async () => (await new Promise((r) => setTimeout(r, 6)), true));
    let refusals = 1;
    h.state.fail = (path) => (path.startsWith('/data/') && refusals-- > 0 ? refused('io') : null);
    h.keeper.discarded([store], true);
    await h.keeper.flush();
    await h.keeper.flush();
    assert.deepEqual(await h.drafts(), [], calls);
    h.keeper.stop();
  }
});

test('anything at any time over a slow disk: what is unsaved is kept, what is not is not, and no stamp is on typing the save did not write', async () => {
  // Side by side: each is mostly waiting for its slow disk.
  const walk = async (seed: number): Promise<void> => {
    let a = seed * 7919;
    const r = (n: number): number => (a = (Math.imul(a, 1103515245) + 12345) >>> 0, (a >>> 8) % n);
    const h = harness({ [PLAN]: 'one two three' }, { pause: 4, burst: 12, slow: () => r(5) });
    const store = h.open(PLAN);
    const view = h.views[0]!;
    const log: string[] = [];
    let saving: Promise<unknown> = Promise.resolve();
    // Whenever the reader's file has just been written, a draft that says it is that file holds nothing more than that file.
    h.state.onWrite = async (path) => {
      if (path !== PLAN) return;
      for (const d of await h.drafts()) {
        if (d.saving === null || d.over.size !== base.length || d.over.sha256 !== (await sha256(base))) continue;
        assert.equal(await sha256(over(d.places, base)), d.saving.sha256, `seed ${seed}: ${log.join(', ')}`);
      }
    };
    let base = store.snapshot().disk!;
    for (let i = 0; i < 14; i++) {
      const size = store.snapshot().buffer.bytes.length;
      const what = r(8);
      log.push(String(what));
      if (what <= 1) await put(store, r(size + 1), size, 'abc'.slice(r(3)));
      else if (what === 2) {
        const at = r(size + 1);
        h.type([{ start: at, end: at, text: enc('typed') }]);
      } else if (what === 3 && view.text) {
        const text = dec(over(view.text.splices.map((s) => ({ from: s.start, to: s.end, text: s.text })), view.text.over.bytes));
        view.text = null;
        await store.commitSource(text);
      } else if (what === 4 || what === 5) {
        h.state.fail = r(3) === 0 ? (path) => (path === PLAN ? refused('io') : null) : null;
        if (view.text) {
          const text = dec(over(view.text.splices.map((s) => ({ from: s.start, to: s.end, text: s.text })), view.text.over.bytes));
          view.text = null;
          await store.commitSource(text);
        }
        base = store.snapshot().disk!;
        saving = store.save();
        if (r(2) === 0) await saving;
      } else if (what === 6 && !view.text) await store.undo();
      else await new Promise((done) => setTimeout(done, r(14)));
      // What is typed is over the buffer it was typed on; a change that is not a fold takes it over here, as leaving Source would.
      if (view.text && view.text.over.bytes !== store.snapshot().buffer.bytes) {
        view.text = null;
        h.keeper.typed(view);
      }
    }
    await saving;
    h.state.fail = null;
    await h.keeper.flush();
    await new Promise((done) => setTimeout(done, 30));
    await h.keeper.flush();
    const snap = store.snapshot();
    const now = dec(view.text ? over(view.text.splices.map((s) => ({ from: s.start, to: s.end, text: s.text })), snap.buffer.bytes) : snap.buffer.bytes);
    const all = (await h.drafts()).map((d) => dec(over(d.places, snap.disk!)));
    assert.deepEqual(all, now === dec(snap.disk!) ? [] : [now], `seed ${seed}: ${log.join(', ')}`);
    h.keeper.stop();
  };
  await Promise.all(Array.from({ length: 60 }, (_, i) => walk(i + 1)));
});

test('a draft that could not be written is tried again as the window closes', async () => {
  const h = harness({ [PLAN]: 'one' });
  const store = h.open(PLAN);
  h.state.fail = (path) => (path.startsWith('/data/') ? refused('io', 'the disk is full') : null);
  await put(store, 0, 3, 'ONE');
  await until('said', () => h.told.length === 1);
  h.state.fail = null;
  await h.keeper.flush();
  assert.equal(await h.kept('one'), 'ONE');
});

test('a store that closes unasked leaves its draft; "without saving" empties it, only once the document goes', async () => {
  const h = harness({ [PLAN]: 'one', '/w/b.md': 'two' });
  const a = h.open(PLAN);
  await put(a, 0, 3, 'ONE');
  a.close();
  await h.keeper.flush();
  assert.equal(await h.kept('one'), 'ONE');

  const b = h.open('/w/b.md');
  await put(b, 0, 3, 'TWO');
  await h.keeper.flush();
  h.keeper.discarded([b], false);
  await h.keeper.flush();
  // The open that was to replace it has not landed: the document is still here, and so is its draft.
  assert.equal((await h.drafts()).length, 2);
  h.keeper.leaving(h.views[0]!);
  h.views[0]!.shown = null;
  b.close();
  await h.keeper.flush();
  assert.deepEqual((await h.drafts()).map((d) => d.path), [PLAN]);
});

test('typing after "without saving" was answered takes the answer back', async () => {
  const h = harness({ [PLAN]: 'one' });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  h.keeper.discarded([store], false);
  await put(store, 3, 3, '!');
  store.close();
  await h.keeper.flush();
  assert.equal(await h.kept('one'), 'ONE!');
});

test('a window closed without saving empties the drafts of what was answered, and of nothing else', async () => {
  const h = harness({ [PLAN]: 'one', '/w/b.md': 'two' });
  const a = h.open(PLAN);
  const b = h.open('/w/b.md', 1);
  await put(a, 0, 3, 'ONE');
  await put(b, 0, 3, 'TWO');
  h.keeper.discarded([a], true);
  await h.keeper.flush();
  assert.deepEqual((await h.drafts()).map((d) => d.path), ['/w/b.md']);
});

test('text typed in two panes over different versions of one file is two drafts, neither written over the other', async () => {
  const h = harness({ [PLAN]: 'one two' });
  const store = h.open(PLAN);
  h.open(PLAN, 1, store);
  const old = store.snapshot().buffer;
  await put(store, 0, 3, 'ONE');
  h.views[1]!.apart = true;
  h.type([{ start: 7, end: 7, text: enc(' three') }], 1, old);
  await h.keeper.flush();
  assert.deepEqual((await h.drafts()).map((d) => dec(over(d.places, enc('one two')))).sort(), ['ONE two', 'one two three']);
  // Its text is the store's again: one draft.
  h.views[1]!.text = null;
  h.keeper.typed(h.views[1]!);
  await h.keeper.flush();
  assert.equal(await h.kept('one two'), 'ONE two');
});

test('a name that may hold secrets, a deny rule, a scratch document: nothing is written', async () => {
  const h = harness({ '/w/.env': 'A=1', '/w/private/p.md': 'one', '/config/collection.toml': '[deny]\nglobs = ["**/private/**"]\n' });
  for (const path of ['/w/.env', '/w/private/p.md']) await put(h.open(path), 0, 1, 'zz');
  await h.keeper.flush();
  assert.deepEqual(h.state.writes, []);
});

test('keep_unsaved = false keeps nothing, and empties what was kept of an open document', async () => {
  const h = harness({ [PLAN]: 'one' });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  await h.keeper.flush();
  assert.equal((await h.drafts()).length, 1);
  h.disk.set('/config/config.toml', enc('keep_unsaved = false\n'));
  await put(store, 0, 0, '-');
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
});

test('a folder that refuses is said once, the last whole draft stays, and a later write clears it', async () => {
  const h = harness({ [PLAN]: 'one' });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  await h.keeper.flush();
  h.state.fail = (path) => (path.startsWith('/data/') ? refused('io', 'the disk is full') : null);
  for (const more of ['a', 'b', 'c']) {
    await put(store, 0, 0, more);
    await h.keeper.flush();
  }
  assert.deepEqual(h.told, ['Marxy could not keep your unsaved changes to plan.md · the disk is full · they are still here, and Save works as before']);
  assert.equal(await h.kept('one'), 'ONE');
  h.state.fail = null;
  await put(store, 0, 0, 'd');
  await h.keeper.flush();
  assert.equal(await h.kept('one'), 'dcbaONE');
});

test('a rename writes the new path into the draft', async () => {
  const h = harness({ [PLAN]: 'one' });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  await h.keeper.flush();
  await store.rename('/w/plans.md');
  await h.keeper.flush();
  assert.deepEqual((await h.drafts()).map((d) => d.path), ['/w/plans.md']);
});

test('put back: one step over the very bytes, the draft is the document\'s again, and a save empties it', async () => {
  const h = harness({ [PLAN]: 'one two three' });
  const first = h.open(PLAN);
  await put(first, 0, 3, 'ONE');
  await put(first, 8, 13, '3');
  await h.keeper.flush();
  h.keeper.stop();
  h.views[0]!.shown = null;
  // The next start.
  const next = h.start();
  const [slot] = (await next.shelf.read()).drafts as [Slot];
  const draft = ((await decodeDraft(slot.bytes)) as { draft: Draft }).draft;
  h.disk.set('/w/other.md', enc('one two!'));
  const other = openDocumentStore({ writeFileAtomic: h.shell.writeFileAtomic }, '/w/other.md', enc('one two!'));
  assert.equal(await next.putBack(other, slot, draft), 'moved');
  const store = openDocumentStore({ writeFileAtomic: h.shell.writeFileAtomic }, PLAN, h.disk.get(PLAN)!);
  await put(store, 0, 0, '?');
  assert.equal(await next.putBack(store, slot, draft), 'changed');
  await store.undo();
  assert.equal(await next.putBack(store, slot, draft), 'done');
  assert.equal(dec(store.snapshot().buffer.bytes), 'ONE two 3');
  assert.equal(dec(h.disk.get(PLAN)!), 'one two three');
  await next.flush();
  const [again] = await h.drafts();
  assert.equal(again!.run, next.run);
  assert.equal(again!.places.length, 2);
  await store.undo();
  assert.equal(dec(store.snapshot().buffer.bytes), 'one two three');
  await store.redo();
  await store.save();
  await next.flush();
  assert.deepEqual(await h.drafts(), []);
  next.stop();
});
