// What another program changed, with the reader's own words typed in Source on both sides of it: the typed text comes
// into the store as one splice from its first change to its last, over a place it never touched.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { openDocumentStore, type DocumentStore } from '../document/store.ts';
import { createSince, type SinceTracker } from './since.ts';

const enc = new TextEncoder();
const dec = new TextDecoder();
const PATH = '/r/plan.md';
const doc = (n: number, change: Record<number, string> = {}): string => Array.from({ length: n }, (_, i) => `${change[i] ?? `Paragraph ${i} as it was.`}\n`).join('\n');
const open = (text: string): DocumentStore => openDocumentStore({ async writeFileAtomic() {}, async writeFileNew() {} }, PATH, enc.encode(text));

function follow(store: DocumentStore): { since: SinceTracker; settle(): void } {
  const waiting = new Set<() => void>();
  const since = createSince({
    shown: () => [{ store, grows: false }],
    onAnyDocumentChange: () => () => {},
    wait: (fn) => (waiting.add(fn), () => waiting.delete(fn)),
  });
  return {
    since,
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
