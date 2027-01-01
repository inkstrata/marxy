// What another program changed, with the reader's own words typed in Source on both sides of it: the typed text comes
// into the store as one splice from its first change to its last, over a place it never touched.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createStoreRegistry } from '../document/registry.ts';
import { openDocumentStore, type DocumentStore } from '../document/store.ts';
import { sinceWords } from '../frame/since-chip.ts';
import { createSince, type SinceTracker } from './since.ts';

const enc = new TextEncoder();
const dec = new TextDecoder();
const PATH = '/r/plan.md';
const doc = (n: number, change: Record<number, string> = {}): string => Array.from({ length: n }, (_, i) => `${change[i] ?? `Paragraph ${i} as it was.`}\n`).join('\n');
const openBytes = (bytes: Uint8Array, path = PATH): DocumentStore => openDocumentStore({ async writeFileAtomic() {}, async writeFileNew() {} }, path, bytes, undefined, { lazy: true });
const open = (text: string, path = PATH): DocumentStore => openBytes(enc.encode(text), path);

function follow(store: DocumentStore): { since: SinceTracker; settle(): void; show(next: DocumentStore): void } {
  let shown = store;
  let sync = (): void => {};
  const waiting = new Set<() => void>();
  const since = createSince({
    shown: () => [{ store: shown, grows: false }],
    onAnyDocumentChange: (cb) => ((sync = cb), () => {}),
    wait: (fn) => (waiting.add(fn), () => waiting.delete(fn)),
  });
  return {
    since,
    show(next) {
      shown = next;
      sync();
    },
    settle() {
      for (const fn of [...waiting]) {
        waiting.delete(fn);
        fn();
      }
    },
  };
}

/** The whole of the typed text folded in, as leaving Source and a press of the key do it. */
async function fold(store: DocumentStore, text: string): Promise<void> {
  await store.commitSource(text);
}

const marked = (since: SinceTracker, store: DocumentStore): string[] =>
  (since.of(PATH)?.places ?? []).map((p) => dec.decode(store.snapshot().buffer.bytes.subarray(p.start, p.end)));

for (const [name, theirs, typed, want] of [
  ['above and below it', { 4: 'Theirs!' }, { 1: 'Mine, above.', 4: 'Theirs!', 6: 'Mine, below.' }, ['Theirs!']],
  ['only added above and below it', { 4: 'Theirs!' }, { 1: 'Then Paragraph 1 as it was.', 4: 'Theirs!', 6: 'Paragraph 6 as it was. Yes.' }, ['Theirs!']],
  ['on both sides of two of them', { 2: 'Theirs, é.', 4: 'Again.' }, { 1: 'Mine.', 2: 'Theirs, é.', 3: 'Mine.', 4: 'Again.', 5: 'Mine.' }, ['Theirs, é', 'Again']],
  ['in the same paragraph, before and after it', { 4: 'Paragraph 4 as they left it.' }, { 4: 'My paragraph 4 as they left it, and mine.' }, ['they left it']],
] as const) {
  for (const when of ['after', 'before'] as const) {
    test(`words typed ${name}, folded ${when} the places are worked out: still marked, and unseen until looked at`, async () => {
      const store = open(doc(8));
      const { since, settle } = follow(store);
      await store.reload(enc.encode(doc(8, theirs)));
      if (when === 'after') settle();
      await fold(store, doc(8, typed));
      settle();
      assert.deepEqual(marked(since, store), want);
      assert.equal(since.of(PATH)?.unseen, true);
      for (let i = 0; i < want.length; i++) assert.equal(since.step(PATH, 0).kind, 'place');
      assert.equal(since.step(PATH, 0).kind, 'end');
      assert.equal(since.of(PATH)?.unseen, false);
    });
  }
}

test('typed on both sides and taken back: the place is where it was', async () => {
  const store = open(doc(8));
  const { since, settle } = follow(store);
  await store.reload(enc.encode(doc(8, { 4: 'Theirs!' })));
  settle();
  const before = since.of(PATH)!.places;
  await fold(store, doc(8, { 1: 'Mine, above.', 4: 'Theirs!', 6: 'Mine, below.' }));
  await store.undo();
  assert.deepEqual(since.of(PATH)?.places, before);
});

test('the words of the place typed over, with more above and below: that place is the reader’s now', async () => {
  const store = open(doc(8));
  const { since, settle } = follow(store);
  await store.reload(enc.encode(doc(8, { 2: 'Theirs!', 4: 'Again.' })));
  settle();
  await fold(store, doc(8, { 1: 'Mine.', 2: 'Theirs!', 4: '', 6: 'Mine.' }));
  assert.deepEqual(marked(since, store), ['Theirs!']);
});

/** Another program changes a line in the middle of `was`, the reader types over words near both ends, and what is marked. */
async function markedBetween(was: readonly string[], end: string, encoded?: (text: string) => Uint8Array): Promise<{ marked: string[]; unseen: boolean | undefined }> {
  const bytesOf = encoded ?? ((text: string) => enc.encode(text));
  const middle = was.length >> 1;
  const changed = (lines: readonly string[], at: number, line: string): string[] => lines.map((l, i) => (i === at ? line : l));
  const theirs = changed(was, middle, `Theirs${was[middle]}`);
  const store = openBytes(bytesOf(was.join(end)));
  const { since, settle } = follow(store);
  await store.reload(bytesOf(theirs.join(end)));
  settle();
  const typed = changed(changed(theirs, 1, `Mine${was[1]!.slice(3)}`), was.length - 2, `Mine too${was[was.length - 2]!.slice(3)}`).join(end);
  if (encoded) await store.apply({ range: { file: PATH, start: 0, end: store.snapshot().buffer.bytes.length }, replacement: encoded(typed), label: 'edit' });
  else await fold(store, typed);
  return { marked: marked(since, store), unseen: since.of(PATH)?.unseen };
}

test('typed at both ends of a file of 120,000 lines: the change between is still marked', async () => {
  const was = Array.from({ length: 120_000 }, (_, i) => `Line ${i} of a long plan, as it was.`);
  assert.deepEqual(await markedBetween(was, '\n'), { marked: ['Theirs'], unseen: true });
});

for (const [name, end] of [
  ['ended by CR alone', '\r'],
  ['ended by CRLF', '\r\n'],
  ['that are all one line, with no space in it', ','],
] as const) {
  test(`lines ${name}: the change between the words typed is still marked`, async () => {
    const was = Array.from({ length: 300 }, (_, i) => `"key${i}":"value${i}"`);
    assert.deepEqual(await markedBetween(was, end), { marked: ['Theirs'], unseen: true });
  });
}

test('bytes read as they are, in UTF-16 or with every kind of line ending: the change between is still marked', async () => {
  const lines = Array.from({ length: 200 }, (_, i) => `Žába ${i}, as it was.${['\n', '\r\n', '\r', '\n\r\n'][i % 4]}`);
  assert.deepEqual((await markedBetween(lines, '')).marked, ['Theirs']);
  const utf16 = await markedBetween(lines, '', (text) => new Uint8Array(Buffer.from(text, 'utf16le')));
  assert.deepEqual(utf16.marked.map((s) => s.replaceAll('\0', '')), ['Theirs']);
});

test('a paragraph far below moved up above a change: the change is still marked, and new', async () => {
  const store = open(doc(20));
  const { since, settle } = follow(store);
  await store.reload(enc.encode(doc(20, { 4: 'Theirs!' })));
  settle();
  const parts = doc(20, { 4: 'Theirs!' }).slice(0, -1).split('\n\n');
  parts.splice(2, 0, ...parts.splice(15, 1));
  await fold(store, `${parts.join('\n\n')}\n`);
  assert.deepEqual(marked(since, store), ['Theirs!']);
  assert.equal(since.of(PATH)?.unseen, true);
  assert.equal(since.step(PATH, 0).kind, 'place');
});

test('typed over exactly, a change is the reader’s; a section moved takes the changes in it along', async () => {
  const store = open('# A\n\nOne.\n\n# B\n\nTwo.\n\n# C\n\nThree.\n');
  const { since, settle } = follow(store);
  await store.reload(enc.encode('# A\n\nOne.\n\n# B\n\nRewritten!\n\n# C\n\nAgain!\n'));
  settle();
  await fold(store, '# B\n\nRewritten!\n\n# A\n\nOne.\n\n# C\n\nAgain!\n');
  assert.deepEqual(marked(since, store), ['Rewritten!', 'Again!']);
  await fold(store, '# B\n\nRewritten!\n\n# A\n\nOne.\n\n# C\n\nMine\n');
  assert.deepEqual(marked(since, store), ['Rewritten!']);
});

test('the change being looked at is rewritten again, with others near it: it stays the one looked at, and the word stays', async () => {
  const store = open(doc(10));
  const { since, settle } = follow(store);
  await store.reload(enc.encode(doc(10, { 2: 'First.', 6: 'Second!' })));
  assert.equal(since.step(PATH, 0).kind, 'place');
  assert.equal(since.step(PATH, 0).kind, 'place');
  for (const words of ['Anew', 'A longer one, and its end too']) {
    await store.reload(enc.encode(doc(10, { 2: words, 6: words, 7: words })));
    assert.equal(since.of(PATH)?.places?.length, 2, 'until they are worked out');
    settle();
    assert.equal(since.of(PATH)?.at, 1);
  }
});

test('no time to find the change among the words typed: it is still said to be there, and is found once there is time', async (t) => {
  const store = open(doc(8));
  const { since, settle } = follow(store);
  await store.reload(enc.encode(doc(8, { 4: 'Theirs!' })));
  settle();
  // Every look at the clock is a second later than the last.
  let now = Date.now();
  const clock = t.mock.method(Date, 'now', () => (now += 1000));
  await fold(store, doc(8, { 1: 'Mine, above.', 4: 'Theirs!', 6: 'Mine, below.' }));
  assert.equal(since.of(PATH)?.places, null);
  assert.equal(since.of(PATH)?.unseen, true);
  clock.mock.restore();
  settle();
  assert.deepEqual(marked(since, store), ['Theirs!']);

  t.mock.method(Date, 'now', () => (now += 1000));
  await fold(store, doc(8, { 1: 'Other words.', 4: 'Theirs!', 6: 'And others.' }));
  settle();
  assert.equal(sinceWords(since.of(PATH)), 'Changed');
  t.mock.restoreAll();
  await store.undo();
  settle();
  assert.deepEqual(marked(since, store), ['Theirs!'], 'found once an edit is taken back');

  t.mock.method(Date, 'now', () => (now += 1000));
  await store.redo();
  settle();
  assert.equal(since.step(PATH, 0).kind, 'incomparable', 'and never that nothing has changed');
});

/** A file two hold, as a pane and the left section's staged changes do: another program changes it, the reader too, and leaves it unsaved. */
async function leftUnsaved(theirs: Record<number, string>, typed: Record<number, string>) {
  let since: SinceTracker | null = null;
  const registry = createStoreRegistry({ onSaved: (path, was, now) => since?.saved(path, was, now) });
  const store = registry.acquire(PATH, () => open(doc(8)));
  registry.acquire(PATH, () => store);
  const world = follow(store);
  since = world.since;
  await store.reload(enc.encode(doc(8, theirs)));
  world.settle();
  await fold(store, doc(8, typed));
  const other = open('other\n', '/r/other.md');
  world.show(other);
  registry.release(store);
  return { ...world, store, other };
}

test('changes held for a file left behind, saved before what another program changed in it was seen: only that is marked', async () => {
  const typed = { 1: 'Mine, above.', 4: 'Paragraph 4 as they left it, and mine.', 6: 'Mine, below.' };
  const { since, settle, show, store, other } = await leftUnsaved({ 2: 'Theirs!', 4: 'Paragraph 4 as they left it.' }, { 2: 'Theirs!', ...typed });
  await store.save();
  show(store);
  settle();
  assert.deepEqual(marked(since, store), ['Theirs!', 'they left it']);
  assert.equal(since.of(PATH)?.unseen, true);
  // The next change by another program is marked beside the first, the reader's own words still not.
  show(other);
  const again = open(doc(8, { 2: 'Theirs!', ...typed, 7: 'And more!' }));
  show(again);
  settle();
  assert.deepEqual(marked(since, again), ['Theirs!', 'they left it', 'And more!']);
});

test('changes held and saved over every word another program changed: the text is the reader’s, and nothing is new', async () => {
  const { since, settle, show, store } = await leftUnsaved({ 4: 'Theirs!' }, { 1: 'Mine.', 4: 'Mine too.' });
  await store.save();
  show(store);
  settle();
  assert.equal(since.of(PATH), null);
});

test('a file changed behind its tab and then saved with the reader’s words in it: only the other program’s are marked', () => {
  const first = open(doc(8));
  const { since, settle, show } = follow(first);
  show(open('other\n', '/r/other.md'));
  since.saved(PATH, enc.encode(doc(8, { 3: 'Theirs!' })), enc.encode(doc(8, { 1: 'Mine.', 3: 'Theirs!', 6: 'Mine.' })));
  const back = open(doc(8, { 1: 'Mine.', 3: 'Theirs!', 6: 'Mine.' }));
  show(back);
  settle();
  assert.deepEqual(marked(since, back), ['Theirs!']);
});

test('no time to tell the reader’s words from the other program’s at such a save: it says the file changed, and marks nothing', async (t) => {
  const { since, settle, show, store } = await leftUnsaved({ 4: 'Theirs!' }, { 1: 'Mine.', 4: 'Theirs!', 6: 'Mine.' });
  let now = Date.now();
  const clock = t.mock.method(Date, 'now', () => (now += 1000));
  await store.save();
  clock.mock.restore();
  show(store);
  settle();
  assert.equal(sinceWords(since.of(PATH)), 'Changed');
  assert.equal(since.of(PATH)?.places, null);
  assert.equal(since.step(PATH, 0).kind, 'memory');
});
