// The keeper over real document stores and a data folder in memory: when a draft is written, what it holds, and the only
// ways it is emptied. Nothing here writes to the reader's file but the store's own save.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocumentStore, type DocumentStore, type StoreIo } from '../document/store.ts';
import { createKeeper, type Keeper, type KeeperView, type ScratchNames } from './keeper.ts';
import { over, type Splice, type TypedText } from './patch.ts';
import { decodeDraft, digestOf, encodeDraft, keptPlaces, sha256, wholeOf, type Draft } from './record.ts';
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
  const state = { fail: null as null | ((path: string, bytes: Uint8Array) => Error | null), writes: [] as string[], onWrite: null as null | ((path: string) => void | Promise<void>) };
  const write = async (path: string, bytes: Uint8Array): Promise<void> => {
    await wait();
    const e = state.fail?.(path, bytes);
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
  /** Stores with changes that no pane shows, as a replace across files leaves them. */
  const heldOnes: DocumentStore[] = [];
  const heldHeard = new Set<() => void>();
  const names = new Map<string, ScratchNames>();
  const start = (): Keeper =>
    createKeeper({
      shell,
      panes: { panes: list, onSplit: (cb) => (split = () => void cb(undefined as never)) },
      ready: Promise.resolve(),
      held: { stores: () => heldOnes.filter((s) => s.snapshot().dirty), onChange: (cb) => (heldHeard.add(cb), () => heldHeard.delete(cb)) },
      scratch: (path) => names.get(path),
      say: (text) => told.push(text),
      pauses: { pause: opts.pause ?? 5, burst: opts.burst ?? 25, ...(opts.slow && { rest: 0 }) },
    });
  const keeper = start();
  const io: StoreIo = { writeFileAtomic: shell.writeFileAtomic, beforeSave: (bytes) => keeper.beforeSave(bytes) };
  const hold = (path: string): DocumentStore => {
    const store = openDocumentStore(io, path, disk.get(path)!);
    heldOnes.push(store);
    store.subscribe(() => heldHeard.forEach((cb) => cb()));
    return store;
  };
  /** A document with no file, born with `text`. */
  const scratch = (text = '', named: ScratchNames = {}, path = 'untitled'): DocumentStore => {
    names.set(path, named);
    return open(path, 0, openDocumentStore(io, path, enc(text)));
  };
  /** Another program writes the file, and the watch tells its store. */
  const outside = async (store: DocumentStore, text: string): Promise<void> => {
    disk.set(store.snapshot().path, enc(text));
    if ((await store.reload(enc(text), { holds: () => views.some((v) => v.store() === store && v.sourceHasUnfoldedEdits()) })) === 'kept') keeper.adrift(store);
  };
  const open = (path: string, view = 0, at?: DocumentStore): DocumentStore => {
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
    assert.equal(all[0]!.over?.sha256, await sha256(enc(base)));
    return dec(over(all[0]!.places, enc(base)));
  };
  return { disk, state, shell, told, views, keeper, open, hold, scratch, outside, type, drafts, kept, start };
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
  const walk = async (seed: number, kind: 'file' | 'scratch' | 'held'): Promise<void> => {
    let a = seed * 7919;
    const r = (n: number): number => (a = (Math.imul(a, 1103515245) + 12345) >>> 0, (a >>> 8) % n);
    const h = harness({ [PLAN]: 'one two three' }, { pause: 4, burst: 12, slow: () => r(5) });
    const store = kind === 'file' ? h.open(PLAN) : kind === 'held' ? h.hold(PLAN) : h.scratch(r(2) === 0 ? '' : 'one two three');
    const view = h.views[0]!;
    const log: string[] = [kind];
    let saving: Promise<unknown> = Promise.resolve();
    // Whenever the reader's file has just been written, a draft that says it is that file holds nothing more than that file.
    h.state.onWrite = async (path) => {
      if (path !== PLAN) return;
      for (const d of await h.drafts()) {
        if (d.saving === null || d.over === null || d.over.size !== base.length || d.over.sha256 !== (await sha256(base))) continue;
        assert.equal(await sha256(over(d.places, base)), d.saving.sha256, `seed ${seed}: ${log.join(', ')}`);
      }
    };
    let base = store.snapshot().disk!;
    for (let i = 0; i < 14; i++) {
      const size = store.snapshot().buffer.bytes.length;
      const what = r(9);
      log.push(String(what));
      if (what <= 1) await put(store, r(size + 1), size, 'abc'.slice(r(3)));
      else if (what === 2 && view.shown) {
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
        // A document with no file has only a Save as.
        saving = store.save(kind === 'scratch' && store.snapshot().path === 'untitled' ? { to: '/w/new.md' } : undefined);
        if (r(2) === 0) await saving;
      } else if (what === 6 && !view.text) await store.undo();
      else if (what === 8 && store.snapshot().path === PLAN) await h.outside(store, `theirs ${r(3)}`);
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
    const drafts = await h.drafts();
    const all = drafts.map((d) => dec(d.over === null ? wholeOf(d)! : over(d.places, snap.disk!)));
    const nothing = now === dec(snap.disk!) || (snap.path === 'untitled' && now === '');
    assert.deepEqual(all, nothing ? [] : [now], `seed ${seed}: ${log.join(', ')}`);
    // The bytes the changes were made on are nowhere else any more: the draft has to say it all by itself.
    if (store.conflict() !== null && all.length > 0 && now !== '') assert.equal(dec(wholeOf(drafts[0]!)!), now, `seed ${seed}: ${log.join(', ')}`);
    h.keeper.stop();
  };
  await Promise.all(Array.from({ length: 180 }, (_, i) => walk(i + 1, (['file', 'scratch', 'held'] as const)[i % 3]!)));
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

test('a name that may hold secrets, a deny rule: nothing is written', async () => {
  const h = harness({ '/w/.env': 'A=1', '/w/private/p.md': 'one', '/config/collection.toml': '[deny]\nglobs = ["**/private/**"]\n' });
  for (const path of ['/w/.env', '/w/private/p.md']) await put(h.open(path), 0, 1, 'zz');
  // An earlier copy of such a file, opened as a document of its own and typed in, is called after it.
  await put(h.scratch('A=0', { label: '.env, the copy of 14:32' }), 0, 1, 'zz');
  await h.keeper.flush();
  assert.deepEqual(h.state.writes, []);
});

test('a document with no file is kept whole once it has changes, with its name and folder; saved to a file, it is let go', async () => {
  const h = harness();
  const store = h.scratch('pasted\n', { label: 'A note', saveIn: '/w/notes' });
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), [], 'only read');
  await put(store, 7, 7, 'and mine\n');
  await h.keeper.flush();
  const [draft] = await h.drafts();
  assert.deepEqual([draft!.over, draft!.label, draft!.saveIn, dec(wholeOf(draft!)!)], [null, 'A note', '/w/notes', 'pasted\nand mine\n']);
  // Typed in Source, not folded in.
  h.type([{ start: 0, end: 0, text: enc('# T\n') }]);
  await h.keeper.flush();
  assert.equal(dec(wholeOf((await h.drafts())[0]!)!), '# T\npasted\nand mine\n');
  h.views[0]!.text = null;
  h.keeper.typed(h.views[0]!);
  assert.equal((await store.save({ to: '/w/notes/a.md' })).result, 'saved');
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
});

test('a document with no file and nothing left in it is not kept', async () => {
  const h = harness();
  const store = h.scratch('pasted');
  await put(store, 0, 3, '');
  await h.keeper.flush();
  assert.equal((await h.drafts()).length, 1);
  await put(store, 0, 3, '');
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
});

test('changes a replace left in files no pane shows are kept, each in its own draft, and go with the save', async () => {
  const paths = ['/w/a.md', '/w/b.md', '/w/c.md'];
  const h = harness(Object.fromEntries(paths.map((p) => [p, `old ${p}`])));
  const stores = paths.map((p) => h.hold(p));
  for (const store of stores) await put(store, 0, 3, 'new');
  await h.keeper.flush();
  assert.deepEqual((await h.drafts()).map((d) => d.path).sort(), paths);
  await stores[1]!.save();
  await stores[2]!.undo();
  await h.keeper.flush();
  assert.deepEqual((await h.drafts()).map((d) => d.path), ['/w/a.md']);
  h.keeper.discarded([stores[0]!], true);
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
});

test('the file changes under the changes: the draft becomes the whole text, and still goes back if the old bytes return', async () => {
  const h = harness({ [PLAN]: 'one two' });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  await h.keeper.flush();
  assert.equal(wholeOf((await h.drafts())[0]!), null);
  await h.outside(store, 'theirs');
  await h.keeper.flush();
  const [draft] = await h.drafts();
  assert.equal(dec(wholeOf(draft!)!), 'ONE two');
  await put(store, 7, 7, ' three');
  await h.keeper.flush();
  assert.equal(dec(wholeOf((await h.drafts())[0]!)!), 'ONE two three');
  h.keeper.stop();
  h.views[0]!.shown = null;
  const next = h.start();
  const [slot] = (await next.shelf.read()).drafts as [Slot];
  const last = ((await decodeDraft(slot.bytes)) as { draft: Draft }).draft;
  const io: StoreIo = { writeFileAtomic: h.shell.writeFileAtomic };
  assert.equal(await next.putBack(openDocumentStore(io, PLAN, enc('theirs')), slot, last), 'moved');
  const back = openDocumentStore(io, PLAN, enc('one two'));
  assert.equal(await next.putBack(back, slot, last), 'done');
  assert.equal(dec(back.snapshot().buffer.bytes), 'ONE two three');
  await next.flush();
  assert.equal((await h.drafts()).length, 1);
  next.stop();
});

test('once the reader has taken the version on disk, what they type next is kept as changes again', async () => {
  const h = harness({ [PLAN]: 'one two' });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  await h.outside(store, 'theirs now');
  await h.keeper.flush();
  assert.equal(dec(wholeOf((await h.drafts())[0]!)!), 'ONE two');
  await store.resolveConflict('theirs');
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
  await put(store, 0, 6, 'mine');
  await h.keeper.flush();
  assert.equal(wholeOf((await h.drafts())[0]!), null);
  assert.equal(await h.kept('theirs now'), 'mine now');
});

test('a whole text there is no room for is kept as its changes', async () => {
  const h = harness({ [PLAN]: 'one two', '/data/draft-01': 'x' });
  // Another draft of nearly all the room there is.
  h.disk.set('/data/draft-01', new Uint8Array(64 * 1024 * 1024 - 2000).fill(120));
  const long = 'y'.repeat(4000);
  h.disk.set(PLAN, enc(long));
  const store = h.open(PLAN);
  await put(store, 0, 1, 'Z');
  await h.outside(store, 'theirs');
  await h.keeper.flush();
  const slot = (await decodeDraft(h.disk.get('/data/draft-02')!)) as { draft: Draft };
  assert.equal(dec(over(slot.draft.places, enc(long))), `Z${long.slice(1)}`);
  assert.deepEqual(h.told, []);
});

test('adopted by a new, empty document: one step, unsaved from its first moment, and the draft goes on as its own', async () => {
  const h = harness();
  await put(h.scratch('', { label: 'A note' }), 0, 0, '\uFEFF# T\r\nbody\r\n');
  await h.keeper.flush();
  h.keeper.stop();
  const next = h.start();
  const [slot] = (await next.shelf.read()).drafts as [Slot];
  const { draft } = (await decodeDraft(slot.bytes)) as { draft: Draft };
  const io: StoreIo = { writeFileAtomic: h.shell.writeFileAtomic };
  const store = openDocumentStore(io, 'untitled:2', enc(''));
  h.views[0]!.shown = store;
  assert.equal(await next.adopt(store, slot, wholeOf(draft)!), true);
  assert.equal(store.snapshot().dirty, true);
  assert.deepEqual(store.snapshot().buffer.bytes, enc('\uFEFF# T\r\nbody\r\n'));
  await next.flush();
  const [again] = await h.drafts();
  assert.deepEqual([again!.path, again!.run], ['untitled:2', next.run]);
  assert.equal(await next.adopt(store, slot, enc('twice')), false);
  next.stop();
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

test('why a document is not kept: off, a name that may hold secrets, a [deny] rule, too large; null for one that is kept or clean', async () => {
  const h = harness({ [PLAN]: 'one', '/r/.env': 'A=1', '/r/private/a.md': 'one' });
  h.disk.set('/config/collection.toml', enc('[deny]\nglobs = ["**/private/**"]\n'));
  const why = async (path: string, text = '-'): Promise<unknown> => {
    const store = h.open(path);
    assert.equal(await h.keeper.whyNot(store), null, 'nothing unsaved');
    await put(store, 0, 0, text);
    return h.keeper.whyNot(store);
  };
  assert.equal(await why('/r/.env'), 'secret');
  assert.equal(await why('/r/private/a.md'), 'denied');
  assert.equal(await why(PLAN), null);
  assert.equal(await why(PLAN, 'x'.repeat(16 * 1024 * 1024 + 1)), 'large');
  assert.equal(await h.keeper.isOff(), false);
  h.disk.set('/config/config.toml', enc('keep_unsaved = false\n'));
  assert.equal(await why(PLAN), 'off');
  assert.equal(await h.keeper.isOff(), true);
});

test('no room for a document is a reason too, said to who asks as it comes and as it goes', async () => {
  const h = harness({ [PLAN]: 'one' });
  for (let n = 1; n <= 99; n++) h.disk.set(`/data/draft-${String(n).padStart(2, '0')}`, enc('taken'));
  const store = h.open(PLAN);
  const heard: unknown[] = [];
  h.keeper.onRoom(() => heard.push('room'));
  await put(store, 0, 0, '-');
  await h.keeper.flush();
  assert.equal(await h.keeper.whyNot(store), 'full');
  assert.equal(heard.length, 1);
  h.disk.set('/data/draft-07', enc(''));
  await put(store, 0, 0, '-');
  await h.keeper.flush();
  assert.equal(await h.keeper.whyNot(store), null);
  assert.equal(heard.length, 2);
  h.disk.clear();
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

// ---- gone back with keeping off --------------------------------------------------------------------------------------

/** `ONE two`, kept by an earlier start, is back in plan.md. `slot`: the shelf's file, as that start wrote it. */
async function backIn(config: string) {
  const h = harness({ [PLAN]: 'one two', '/config/config.toml': config });
  const over = await digestOf(enc('one two'));
  const draft: Draft = { path: PLAN, time: '2026-01-02T10:00:00.000Z', run: 'earlier', over, places: keptPlaces([{ from: 0, to: 3, text: enc('ONE') }], enc('one two')), saving: null };
  const was = await encodeDraft(draft);
  h.disk.set('/data/draft-01', was);
  const store = h.open(PLAN);
  assert.equal(await h.keeper.putBack(store, { number: 1, bytes: was }, draft), 'done');
  await h.keeper.flush();
  const setTo = (text: string): void => void h.disk.set('/config/config.toml', enc(text));
  const writes = (): string[] => h.state.writes.filter((p) => p.startsWith('/data/'));
  const holds = (): Uint8Array => h.disk.get('/data/draft-01')!;
  return { ...h, store, was, setTo, writes, holds };
}
const OFF = 'keep_unsaved = false\n';

test('back with keeping off: typing, an undo, a redo and a save that fails neither write it nor empty it', async () => {
  const h = await backIn(OFF);
  await put(h.store, 7, 7, ' three');
  h.type([{ start: 0, end: 0, text: enc('> ') }]);
  await h.keeper.flush();
  h.views[0]!.text = null;
  await h.store.undo();
  await h.store.undo();
  assert.equal(h.store.snapshot().dirty, false);
  await h.keeper.flush();
  assert.deepEqual(h.holds(), h.was, 'Redo brings the text back');
  await h.store.redo();
  h.state.fail = (path) => (path === PLAN ? refused('io') : null);
  assert.equal((await h.store.save()).result, 'failed');
  await h.keeper.flush();
  assert.deepEqual(h.holds(), h.was);
  assert.deepEqual(h.writes(), []);
  h.state.fail = null;
  assert.equal((await h.store.save()).result, 'saved');
  await h.keeper.flush();
  assert.equal(h.holds().length, 0);
});

test('back with keeping off, it goes with the reader\'s own answer and with no other end', async () => {
  const ends: Record<string, { readonly kept: boolean; run(h: Awaited<ReturnType<typeof backIn>>): unknown }> = {
    'closed without saving': { kept: false, run: (h) => (h.keeper.discarded([h.store], false), h.store.close()) },
    'the window closed without saving': { kept: false, run: (h) => h.keeper.discarded([h.store], true) },
    'the version on disk taken': { kept: false, run: async (h) => (await h.outside(h.store, 'theirs'), await h.keeper.flush(), assert.deepEqual(h.holds(), h.was), await h.store.resolveConflict('theirs')) },
    'saved under another name': { kept: false, run: (h) => h.store.save({ to: '/w/other.md' }) },
    'closed, and nobody asked': { kept: true, run: (h) => h.store.close() },
    'undone, then closed': { kept: true, run: async (h) => (await h.store.undo(), h.store.close()) },
    'undone, then written by another program': { kept: true, run: async (h) => (await h.store.undo(), await h.outside(h.store, 'theirs')) },
    'the settings cannot be read': { kept: true, run: async (h) => (h.disk.delete('/config/config.toml'), Object.assign(h.shell, { readHead: () => Promise.reject(refused('io')) }), await h.store.undo(), h.store.close()) },
  };
  for (const [what, { kept, run }] of Object.entries(ends)) {
    const h = await backIn(OFF);
    await run(h);
    await h.keeper.flush();
    assert.deepEqual(h.holds(), kept ? h.was : enc(''), what);
  }
});

test('back with keeping off, and its file renamed: the draft says the new name, and nothing else in it is another', async () => {
  const h = await backIn(OFF);
  await put(h.store, 7, 7, ' three');
  await h.store.rename('/w/plans.md');
  await h.keeper.flush();
  const was = ((await decodeDraft(h.was)) as { draft: Draft }).draft;
  assert.deepEqual(await h.drafts(), [{ ...was, path: '/w/plans.md' }]);
  await h.store.save();
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
});

test('its file’s name another document’s, it has no file: kept as text of its own, and with keeping off the draft it came from stays as it was', async () => {
  const h = await backIn('');
  await put(h.store, 7, 7, ' three');
  await h.store.rename('untitled');
  await h.keeper.flush();
  assert.deepEqual((await h.drafts()).map((d) => [d.path, d.over]), [['untitled', null]]);
  assert.equal(dec(wholeOf((await h.drafts())[0]!)!), 'ONE two three', 'whole: there is no file to put it over');

  const off = await backIn(OFF);
  await off.store.rename('untitled');
  await off.keeper.flush();
  assert.deepEqual([off.holds(), off.writes()], [off.was, []]);
});

test('the reader’s version of a file a [deny] rule or its name keeps out is not written either', async () => {
  const h = harness({ '/w/private/p.md': 'one', '/w/open.md': 'one', '/config/collection.toml': '[deny]\nglobs = ["**/private/**"]\n' });
  const version = async (file: string, saveIn: string): Promise<DocumentStore> => {
    const store = h.scratch('one', { label: `Your version of ${file}`, saveIn, file }, `untitled:2/${file}`);
    await put(store, 3, 3, ' two');
    await h.keeper.flush();
    return store;
  };
  const denied = await version('p.md', '/w/private');
  assert.equal(await h.keeper.whyNot(denied), 'denied');
  assert.deepEqual(await h.drafts(), []);
  assert.equal(await h.keeper.whyNot(await version('.env', '/w')), 'secret');
  assert.deepEqual(await h.drafts(), []);
  await version('open.md', '/w');
  assert.deepEqual((await h.drafts()).map((d) => [d.path, d.label, d.saveIn]), [['untitled:2/open.md', 'Your version of open.md', '/w']]);
});

test('back, undone, and another of the same file back in its place: with keeping off, both stay', async () => {
  const h = await backIn(OFF);
  await h.store.undo();
  const was = ((await decodeDraft(h.was)) as { draft: Draft }).draft;
  const other = await encodeDraft({ ...was, run: 'one before' });
  h.disk.set('/data/draft-02', other);
  assert.equal(await h.keeper.putBack(h.store, { number: 2, bytes: other }, was), 'done');
  await h.keeper.flush();
  assert.deepEqual([h.holds(), h.disk.get('/data/draft-02')], [h.was, other]);
});

test('back with keeping on it is the document\'s: written as it changes, emptied by an undo; turned off by hand, what is kept stays', async () => {
  const h = await backIn('');
  await put(h.store, 7, 7, ' three');
  await h.keeper.flush();
  assert.equal(await h.kept('one two'), 'ONE two three');
  await h.store.undo();
  await h.store.undo();
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
  // What is typed from here on did not come from an earlier start.
  await put(h.store, 0, 0, '-');
  await h.keeper.flush();
  h.setTo(OFF);
  await put(h.store, 0, 0, '-');
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);

  const by = await backIn('');
  await put(by.store, 7, 7, ' three');
  await by.keeper.flush();
  by.setTo(OFF);
  await put(by.store, 0, 0, '-');
  await by.keeper.flush();
  assert.equal(await by.kept('one two'), 'ONE two three');
  assert.equal(await by.keeper.whyNot(by.store), 'back');
  by.keeper.turnedOff();
  await by.keeper.flush();
  assert.deepEqual(await by.drafts(), []);
  assert.equal(await by.keeper.whyNot(by.store), 'off');
});

// ---- let go of, and still on the shelf ---------------------------------------------------------------------------------

test('a draft that stays when its document lets go of it is handed on, once, however that comes', async () => {
  const cases: Record<string, (h: ReturnType<typeof harness>, store: DocumentStore) => unknown> = {
    'closed with changes nobody was asked about': (_h, store) => store.close(),
    'closed without saving, and not emptied': (h, store) => ((h.state.fail = () => refused('io')), h.keeper.discarded([store], false), store.close()),
    'the settings cannot be read': (h, store) => (Object.assign(h.shell, { readHead: () => Promise.reject(refused('io')) }), store.close()),
    'its view goes with text typed in it': (h, store) => {
      h.type([{ start: 0, end: 0, text: enc('> ') }]);
      h.keeper.leaving(h.views[0]!);
      h.views[0]!.shown = h.views[0]!.text = null;
      store.close();
    },
    'its view goes, and another still shows the document': (h, store) => {
      h.open(PLAN, 1, store);
      h.type([{ start: 0, end: 0, text: enc('> ') }]);
      h.keeper.leaving(h.views[0]!);
      h.views[0]!.shown = h.views[0]!.text = null;
    },
  };
  for (const [what, run] of Object.entries(cases)) {
    const h = harness({ [PLAN]: 'one two' });
    const handed: number[] = [];
    h.keeper.onUnheld(({ number }) => handed.push(number));
    const store = h.open(PLAN);
    await put(store, 0, 3, 'ONE');
    await h.keeper.flush();
    await run(h, store);
    await h.keeper.flush();
    // Every one on the shelf, but for the open document's own.
    const there = [1, 2].filter((n) => (h.disk.get(`/data/draft-0${n}`)?.length ?? 0) > 0);
    assert.deepEqual(handed, what.endsWith('still shows the document') ? [1] : there, what);
    assert.ok(handed.length > 0, what);
  }
});

test('text held apart in a second pane is handed on when that pane goes, told or not; the document keeps its own', async () => {
  for (const told of [true, false]) {
    const h = harness({ [PLAN]: 'one two' });
    const handed: number[] = [];
    h.keeper.onUnheld(({ number }) => handed.push(number));
    const store = h.open(PLAN);
    h.open(PLAN, 1, store);
    const before = store.snapshot().buffer;
    await put(store, 0, 3, 'ONE');
    h.type([{ start: 7, end: 7, text: enc('!') }], 1, before);
    await h.keeper.flush();
    assert.equal((await h.drafts()).length, 2);
    assert.deepEqual(handed, []);
    if (told) h.keeper.leaving(h.views[1]!);
    h.views[1]!.shown = h.views[1]!.text = null;
    await put(store, 0, 0, '-');
    await h.keeper.flush();
    assert.deepEqual(handed, [2], String(told));
    assert.equal((await h.drafts()).length, 2);
  }
});

test('text held apart is the document\'s own again, and its draft cannot be emptied: handed on, not forgotten', async () => {
  const h = harness({ [PLAN]: 'one two' });
  const handed: number[] = [];
  h.keeper.onUnheld(({ number }) => handed.push(number));
  const store = h.open(PLAN);
  h.open(PLAN, 1, store);
  const before = store.snapshot().buffer;
  await put(store, 0, 3, 'ONE');
  h.type([{ start: 7, end: 7, text: enc('!') }], 1, before);
  await h.keeper.flush();
  assert.equal((await h.drafts()).length, 2);
  h.views[1]!.text = null;
  h.state.fail = (path, bytes) => (path === '/data/draft-02' && bytes.length === 0 ? refused('io') : null);
  await put(store, 0, 0, '-');
  await h.keeper.flush();
  assert.deepEqual(handed, [2]);
  assert.equal((await h.drafts()).length, 2);
});

test('turned off by hand after a draft was written: a save writes nothing newer into it', async () => {
  const h = harness({ [PLAN]: 'one two' }, { pause: 60_000, burst: 60_000 });
  const store = h.open(PLAN);
  await put(store, 0, 3, 'ONE');
  await h.keeper.flush();
  const was = h.disk.get('/data/draft-01')!;
  h.disk.set('/config/config.toml', enc(OFF));
  await put(store, 7, 7, ' three');
  h.state.fail = (path) => (path === PLAN ? refused('io') : null);
  await store.save();
  assert.deepEqual(h.disk.get('/data/draft-01'), was);
  h.state.fail = null;
  await store.save();
  await h.keeper.flush();
  assert.deepEqual(await h.drafts(), []);
});
