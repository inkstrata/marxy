// The page of what was typed: every place, in fences its own text cannot close, and a word when what it replaced was cut.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keptPlaces } from './record.ts';
import { typedPage } from './typed-page.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

test('each place says the line it stood after, what it replaced and what was typed', () => {
  const disk = enc('one\r\n\r\ntwo\r\nthree\r\n');
  const page = typedPage({ places: keptPlaces([{ from: 0, to: 3, text: enc('ONE') }, { from: 7, to: 10, text: enc('') }, { from: 12, to: 12, text: enc('a\r\n```\r\nb') }], disk) }, 'my_plan.md', 'my_plan.md changed after that', 'today, 14.32');
  assert.match(page, /^# What you typed in my\\_plan\.md\n/);
  assert.match(page, /This page is only a view/);
  assert.match(page, /3 places, last typed today, 14\.32\./);
  assert.match(page, /## Place 1 of 3\n\nAt the start of the file\.\n\nInstead of this:\n\n```\none\n```\n\nYou typed:\n\n```\nONE\n```/);
  assert.match(page, /## Place 2 of 3\n\nAfter this line:\n\n```\none\n```\n\nYou took this out:\n\n```\ntwo\n```/);
  assert.match(page, /````\na\n```\nb\n````/);
  assert.ok(!page.includes('\r'));
});

test('only a place at the start says so: one after a long run of empty lines does not', () => {
  const page = typedPage({ places: keptPlaces([{ from: 400, to: 400, text: enc('x') }], enc('\n'.repeat(500))) }, 'a.md', 'a.md changed after that', 'today');
  assert.match(page, /After empty lines\./);
});

test('what a place replaced is said to be cut when it was', () => {
  const page = typedPage({ places: keptPlaces([{ from: 0, to: 9000, text: enc('x') }], enc('y'.repeat(9000))) }, 'a.md', 'a.md is no longer where it was', 'today');
  assert.match(page, /Instead of this, of which this is the first 4,096 of 9,000 bytes/);
});
