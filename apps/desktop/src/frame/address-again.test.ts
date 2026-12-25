// A heading found again among namesakes after headings were added, removed or renamed around it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { headingAgain, type HeadingMark } from './address.ts';

/** A changelog: a title, then releases, each with the parts named after it. */
const log = (...releases: string[][]): HeadingMark[] =>
  [{ level: 1, text: 'Changelog' }, ...releases.flatMap(([name, ...parts]) => [{ level: 2, text: name! }, ...parts.map((text) => ({ level: 3, text }))])]
    .map((h, i) => ({ ...h, start: i * 10 }));

const two = log(['1.0', 'Changed'], ['0.9', 'Changed']);

test('two releases added above: the one named, not a new one', () => {
  const now = log(['1.2', 'Changed'], ['1.1', 'Changed'], ['1.0', 'Changed'], ['0.9', 'Changed']);
  assert.equal(headingAgain(two, 2, now)?.start, 60);
  assert.equal(headingAgain(two, 4, now)?.start, 80);
});

test('two releases removed above', () => {
  const was = log(['1.2', 'Changed'], ['1.1', 'Changed'], ['1.0', 'Changed'], ['0.9', 'Changed']);
  assert.equal(headingAgain(was, 6, two)?.start, 20);
  assert.equal(headingAgain(was, 2, two), undefined, 'its release went with it');
});

test('one added above and one below', () => {
  const now = log(['1.1', 'Changed'], ['1.0', 'Changed'], ['0.9', 'Changed'], ['0.8', 'Changed']);
  assert.equal(headingAgain(two, 2, now)?.start, 40);
  assert.equal(headingAgain(two, 4, now)?.start, 60);
  const one = log(['1.0', 'Changed']);
  assert.equal(headingAgain(one, 2, log(['1.1', 'Changed'], ['1.0', 'Changed'], ['0.9', 'Changed']))?.start, 40);
});

test('the named one deleted: its namesake is not taken for it', () => {
  assert.equal(headingAgain(two, 2, log(['1.0'], ['0.9', 'Changed'])), undefined);
  assert.equal(headingAgain(two, 4, log(['1.0', 'Changed'], ['0.9'])), undefined);
  assert.equal(headingAgain(log(['1.0', 'Changed'], ['0.9']), 2, log(['1.0'], ['0.9', 'Changed'])), undefined, 'one typed in elsewhere');
  assert.equal(headingAgain(log(['1.0', 'Changed', 'Changed']), 2, log(['1.0', 'Changed'])), undefined, 'two alike in one release: which one went cannot be told');
});

test('all of them renamed: none', () => {
  assert.equal(headingAgain(two, 2, log(['1.0', 'Fixed'], ['0.9', 'Fixed'])), undefined);
});

test('a new title over everything loses none of them', () => {
  const now = two.map((h) => (h.level === 1 ? { ...h, text: 'History' } : h));
  assert.equal(headingAgain(two, 4, now)?.start, 40);
});
