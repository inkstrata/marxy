// What changed since the reader last had a file in front of them, over real document stores: what each rewrite, edit, save
// and return to a tab leaves to see, and what is kept in memory for it.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { openDocumentStore, type DocumentStore } from '../document/store.ts';
import { createSince, type SinceDeps, type SinceTracker } from './since.ts';

const enc = new TextEncoder();
const PATH = '/r/plan.md';
const doc = (n: number, change: Record<number, string> = {}): string => Array.from({ length: n }, (_, i) => `${change[i] ?? `Paragraph ${i} as it was.`}\n`).join('\n');

interface World {
  readonly since: SinceTracker;
  readonly heard: string[];
  show(...stores: { store: DocumentStore; grows?: boolean }[]): void;
  /** Runs what waits for the rewrites to settle. */
  settle(): void;
  waits(): number;
}

function world(limits?: SinceDeps['limits']): World {
  let shown: { store: DocumentStore; grows: boolean }[] = [];
  let sync = (): void => {};
  const waiting = new Set<() => void>();
  const since = createSince({
    shown: () => shown,
    onAnyDocumentChange: (cb) => ((sync = cb), () => {}),
    limits,
    wait: (fn) => (waiting.add(fn), () => waiting.delete(fn)),
  });
  const heard: string[] = [];
  since.onChange((path) => heard.push(path));
  return {
    since,
    heard,
    show(...stores) {
      shown = stores.map((s) => ({ store: s.store, grows: s.grows === true }));
      sync();
    },
    settle() {
      for (const fn of [...waiting]) {
        waiting.delete(fn);
        fn();
      }
    },
    waits: () => waiting.size,
  };
}

const open = (text: string, path = PATH): DocumentStore => openDocumentStore({ async writeFileAtomic() {}, async writeFileNew() {} }, path, enc.encode(text));
const lines = (w: World, store: DocumentStore): string[] => {
  const { path, buffer } = store.snapshot();
  return (w.since.of(path)?.places ?? []).map((p) => (p.kind === 'removed' ? `-${p.removed}` : new TextDecoder().decode(buffer.bytes.subarray(p.start, p.end))));
};

test('two rewrites in a row: the changes of both are places, and the steps go through each once', async () => {
  const w = world();
  const store = open(doc(10));
  w.show({ store });
  assert.equal(w.since.of(PATH), null);
  await store.reload(enc.encode(doc(10, { 2: 'The first rewrite.' })));
  await store.reload(enc.encode(doc(10, { 2: 'The first rewrite.', 7: 'The second rewrite.' })));
  assert.equal(w.waits(), 1, 'a burst is compared once');
  w.settle();
  assert.deepEqual(lines(w, store), ['The first rewrite', 'The second rewrite']);
  assert.equal(w.since.of(PATH)?.unseen, true);
  const kinds = [0, 0, 0].map(() => {
    const s = w.since.step(PATH, 0);
    return s.kind === 'place' ? `${s.at + 1} of ${s.of}` : s.kind;
  });
  assert.deepEqual(kinds, ['1 of 2', '2 of 2', 'end']);
  assert.equal(w.since.of(PATH)?.unseen, false, 'seen');
  // Asked again, the same comparison comes back until something else is new.
  assert.equal(w.since.step(PATH, 0).kind, 'place');
});

test('the walk starts at the first change in view or below it, and goes round to the ones above', async () => {
  const w = world();
  const store = open(doc(10));
  w.show({ store });
  await store.reload(enc.encode(doc(10, { 1: 'One.', 5: 'Five.', 8: 'Eight.' })));
  const at = (): string => {
    const s = w.since.step(PATH, 60);
    return s.kind === 'place' ? String(s.at) : s.kind;
  };
  assert.deepEqual([at(), at(), at(), at()], ['1', '2', '0', 'end'], 'compared on the press, with no wait for it');
});

test('after what was new is seen, the next rewrite is compared with what was in front then', async () => {
  const w = world();
  const store = open(doc(10));
  w.show({ store });
  await store.reload(enc.encode(doc(10, { 2: 'First.' })));
  w.since.step(PATH, 0);
  assert.equal(w.since.putAway(PATH), true);
  assert.equal(w.since.putAway(PATH), false);
  await store.reload(enc.encode(doc(10, { 2: 'First.', 7: 'Second.' })));
  w.settle();
  assert.deepEqual(lines(w, store), ['Second']);
});

test('a rewrite while the marks are up keeps them up, at the same place, with the new one among them', async () => {
  const w = world();
  const store = open(doc(10));
  w.show({ store });
  await store.reload(enc.encode(doc(10, { 5: 'Five.' })));
  w.since.step(PATH, 0);
  await store.reload(enc.encode(doc(10, { 1: 'One, and longer than it was before.', 5: 'Five.' })));
  assert.deepEqual(lines(w, store), ['Five'], 'moved with the text at once');
  w.settle();
  assert.deepEqual(lines(w, store), ['One, and longer than it was before', 'Five']);
  assert.equal(w.since.of(PATH)?.at, 1);
  assert.equal(w.since.of(PATH)?.unseen, true);
});

test('put back as it was, there is nothing to see', async () => {
  const w = world();
  const store = open(doc(4));
  w.show({ store });
  await store.reload(enc.encode(doc(4, { 1: 'x' })));
  await store.reload(enc.encode(doc(4)));
  assert.equal(w.since.of(PATH), null);
  assert.equal(w.since.step(PATH, 0).kind, 'none');
});

test('a save of the reader’s own ends the comparison: their edit is no outside change', async () => {
  const w = world();
  const store = open(doc(4));
  w.show({ store });
  await store.reload(enc.encode(doc(4, { 1: 'x' })));
  await store.apply({ range: { file: PATH, start: 0, end: 0 }, replacement: 'Mine. ', label: 'edit' });
  await store.save();
  assert.equal(w.since.of(PATH), null);
  await store.reload(enc.encode(`Mine. ${doc(4, { 1: 'x', 3: 'y' })}`));
  w.settle();
  assert.equal(lines(w, store).length, 1, 'only the change after the save');
});

test('the reader’s unsaved edit moves the places, and one it lands in is seen', async () => {
  const w = world();
  const store = open(doc(8));
  w.show({ store });
  await store.reload(enc.encode(doc(8, { 2: 'Two.', 6: 'Six.' })));
  w.settle();
  await store.apply({ range: { file: PATH, start: 0, end: 0 }, replacement: 'Mine. ', label: 'edit' });
  assert.deepEqual(lines(w, store), ['Two', 'Six']);
  const six = w.since.of(PATH)!.places![1]!;
  await store.apply({ range: { file: PATH, start: six.start - 2, end: six.start + 2 }, replacement: 'abcd', label: 'edit' });
  assert.deepEqual(lines(w, store), ['Two']);
  await store.undo();
  await store.undo();
  assert.deepEqual(lines(w, store), ['Two']);
});

test('an edit made before the places are worked out is not one of them', async () => {
  const w = world();
  const store = open(doc(8));
  w.show({ store });
  await store.reload(enc.encode(doc(8, { 6: 'Six.' })));
  await store.apply({ range: { file: PATH, start: 0, end: 0 }, replacement: 'Mine. ', label: 'edit' });
  w.settle();
  assert.deepEqual(lines(w, store), ['Six']);
});

test('a log that grows says nothing; a log replaced says so, and a page of prose that grows does', async () => {
  const w = world();
  const log = '/r/app.log';
  const store = open('one\ntwo\n', log);
  w.show({ store, grows: true });
  await store.append(enc.encode('three\n'), { from: 8 });
  await store.reload(enc.encode('one\ntwo\nthree\nfour\n'));
  assert.equal(w.since.of(log), null);
  assert.equal(w.waits(), 0, 'and nothing is compared');
  await store.reload(enc.encode('begun again\n'));
  w.settle();
  assert.equal(w.since.of(log)?.unseen, true);
  const prose = open(doc(2));
  w.show({ store: prose });
  await prose.reload(enc.encode(`${doc(2)}\nMore.\n`));
  w.settle();
  assert.deepEqual(lines(w, prose), ['More.']);
});

test('line endings alone are nothing to see, and a file replaced has no places to walk', async () => {
  const w = world();
  const store = open(doc(20));
  w.show({ store });
  await store.reload(enc.encode(doc(20).replace(/\n/g, '\r\n')));
  w.settle();
  assert.deepEqual(w.since.of(PATH)?.found, { whole: false, spacing: true, exact: true });
  assert.equal(w.since.step(PATH, 0).kind, 'spacing');
  await store.reload(enc.encode(Array.from({ length: 30 }, (_, i) => `Another file, line ${i}.`).join('\n')));
  assert.equal(w.since.step(PATH, 0).kind, 'whole');
  assert.equal(w.since.of(PATH)?.at, null);
});

test('a save of a file no pane shows is the reader’s own; over a change they were not told of, that change is still new', () => {
  const w = world();
  const first = open(doc(6));
  const other = open('other\n', '/r/other.md');
  w.show({ store: first });
  w.show({ store: other });
  w.since.saved(PATH, enc.encode(doc(6)), enc.encode(doc(6, { 3: 'Mine.' })));
  w.show({ store: open(doc(6, { 3: 'Mine.' })) });
  w.settle();
  assert.equal(w.since.of(PATH), null);
  w.show({ store: other });
  w.since.saved(PATH, enc.encode(doc(6, { 1: 'Theirs.', 3: 'Mine.' })), enc.encode(doc(6, { 1: 'Theirs.', 3: 'Mine again.' })));
  const back = open(doc(6, { 1: 'Theirs.', 3: 'Mine again.' }));
  w.show({ store: back });
  w.settle();
  assert.equal(w.since.of(PATH)?.unseen, true);
});

test('a file rewritten while its tab was behind says so on the way back; a closed tab forgets', async () => {
  const w = world();
  const first = open(doc(6));
  const other = open('other\n', '/r/other.md');
  w.show({ store: first });
  w.show({ store: other });
  first.close();
  assert.equal(w.since.of(PATH), null);
  const again = open(doc(6, { 3: 'Rewritten behind.' }));
  w.show({ store: again });
  w.settle();
  assert.deepEqual(lines(w, again), ['Rewritten behind']);
  w.show({ store: other });
  w.since.retain(['/r/other.md']);
  assert.equal(w.since.keptBytes(), 0);
  w.show({ store: open(doc(6, { 3: 'x' })) });
  assert.equal(w.since.of(PATH), null, 'opened anew');
});

test('a rename takes the comparison along, and another reading of the bytes ends it', async () => {
  const w = world();
  const store = open(doc(6));
  w.show({ store });
  await store.reload(enc.encode(doc(6, { 3: 'x' })));
  await store.rename('/r/named.md');
  assert.equal(w.since.of(PATH), null);
  assert.equal(w.since.of('/r/named.md')?.unseen, true);
  w.since.moved({ from: '/r', to: '/s', folder: true });
  assert.equal(w.since.of('/s/named.md')?.unseen, true);
  w.since.forget('/s/named.md');
  assert.equal(w.since.of('/s/named.md'), null);
});

test('what is kept has a limit: a file too big is not kept, and the tabs looked at longest ago let go first', async () => {
  const w = world({ file: 1000, all: 1500 });
  const big = open('x'.repeat(2000), '/r/big.md');
  w.show({ store: big });
  await big.reload(enc.encode('y'.repeat(2000)));
  assert.deepEqual([w.since.of('/r/big.md')?.lost, w.since.of('/r/big.md')?.base, w.since.of('/r/big.md')?.unseen], ['large', null, true]);
  assert.equal(w.since.step('/r/big.md', 0).kind, 'large');
  assert.equal(w.since.of('/r/big.md')?.unseen, false);
  for (const name of ['a', 'b', 'c']) w.show({ store: open(name.repeat(700), `/r/${name}.md`) });
  w.show({ store: big });
  assert.ok(w.since.keptBytes() <= 1500, String(w.since.keptBytes()));
  w.show({ store: open('a'.repeat(700), '/r/a.md') });
  assert.equal(w.since.of('/r/a.md'), null, 'the same file is known by its hash');
  w.show({ store: big });
  w.show({ store: open('b'.repeat(700), '/r/b.md') });
  w.show({ store: big });
  w.show({ store: open('c'.repeat(700), '/r/c.md') });
  w.show({ store: big });
  w.show({ store: open('A'.repeat(700), '/r/a.md') });
  assert.equal(w.since.step('/r/a.md', 0).kind, 'memory');
});

test('a document no pane shows any more is let go, though what is kept of its file stays', async () => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc') as () => void;
  const w = world();
  const follower = async (path: string, rewrite: boolean): Promise<WeakRef<object>> => {
    const store = open(doc(4), path);
    // What follows a document is reached through it, as its view is.
    const view = { path };
    store.subscribe(() => void view.path);
    w.show({ store });
    if (rewrite) await store.reload(enc.encode(doc(4, { 1: 'x' })));
    return new WeakRef(view);
  };
  const left = [await follower('/r/one.md', false), await follower('/r/two.md', true)];
  w.settle();
  w.show();
  for (let i = 0; i < 10 && left.some((ref) => ref.deref() !== undefined); i++) {
    await new Promise((resolve) => setImmediate(resolve));
    gc();
  }
  assert.deepEqual(left.map((ref) => ref.deref()), [undefined, undefined], 'still held');
  assert.ok(w.since.keptBytes() > 0, 'the bytes to compare with are kept for the tab');
});
