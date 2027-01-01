// What a question says: the words a reader answers on, for each way a draft can be found.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { namesOf, question, questionOfSeveral } from './offer.ts';
import type { Draft } from './record.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const NONE = new Uint8Array(0);
const place = (from: number, to: number, text: string) => ({ from, to, text: enc(text), lead: NONE, was: NONE });
const draft = (more: Partial<Draft> = {}): Draft => ({ path: '/w/plan.md', time: 'unknown', run: 'a', over: { size: 9, sha256: '' }, places: [place(1, 2, 'x')], saving: null, ...more });
const fresh = (text: string, label?: string, time = 'unknown'): Draft => draft({ path: 'untitled', over: null, places: [place(0, 0, text)], time, ...(label !== undefined && { label }) });
const WHEN = 'last typed at a time that was not kept';

test('a new document is told by how it begins and how long it is', () => {
  assert.equal(question(fresh('\n## Milk\nand bread\n'), 'a new document', 'same'), `Marxy closed before a new document was saved · “Milk”, 3 words, ${WHEN}`);
  assert.equal(question(fresh('Groceries for the long weekend away'), 'a new document', 'same'), `Marxy closed before a new document was saved · “Groceries for the long…”, 6 words, ${WHEN}`);
  assert.equal(question(fresh(' \n'), 'a new document', 'same'), `Marxy closed before a new document was saved · 0 words, ${WHEN}`);
  assert.match(question(fresh('word '.repeat(100_000)), 'a new document', 'same'), /…”, 488\.3 KB, last/);
});

test('changes that cannot go back say so, and that the whole text is kept when it is', () => {
  assert.equal(question(draft(), 'plan.md', 'changed'), `plan.md has changed on disk, so your unsaved changes cannot go back into it · 1 place, ${WHEN}`);
  const whole = draft({ places: [place(0, 9, 'one two three')] });
  assert.equal(question(whole, 'plan.md', 'changed'), `plan.md has changed on disk, so your unsaved changes cannot go back into it · the whole text as you had it is kept, 3 words, ${WHEN}`);
  assert.match(question(whole, 'plan.md', 'gone'), /^plan\.md is no longer where it was, .* · the whole text as you had it is kept, 3 words, /);
  assert.equal(question(whole, 'plan.md', 'same'), `Marxy closed before your changes to plan.md were saved · 1 place, ${WHEN}`);
  // The reader closed the document, and Marxy stayed open.
  assert.equal(question(whole, 'plan.md', 'same', true), `Your changes to plan.md were not saved · 1 place, ${WHEN}`);
  assert.match(question(whole, 'plan.md', 'gone', true), /^plan\.md is no longer where it was, and your changes to it were not saved · /);
});

test('several are counted by document and named, new ones last', () => {
  const at = (path: string): Draft => draft({ path });
  assert.deepEqual(namesOf([at('/w/a.md'), fresh('x'), at('/w/a.md'), fresh('y', 'Notes'), at('/v/a.md')]), ['a.md', '“Notes”', 'a.md', 'a new document']);
  assert.equal(questionOfSeveral(['a.md', 'b.md']), 'Marxy closed before 2 documents were saved: a.md and b.md');
  assert.equal(questionOfSeveral(['a.md', 'b.md', 'c.md']), 'Marxy closed before 3 documents were saved: a.md, b.md and c.md');
  assert.equal(questionOfSeveral(['a.md', 'b.md', 'c.md', 'd.md']), 'Marxy closed before 4 documents were saved: a.md, b.md and 2 more');
});
