// The scroll fraction an HTML page or a message keeps as its place.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scrollFraction, scrollTopFor } from './page-place.ts';

test('a fraction is how far down the scroll range the page is, and is put back as the same share', () => {
  assert.equal(scrollFraction({ scrollTop: 1500, scrollHeight: 4000, clientHeight: 1000 }), 0.5);
  assert.equal(scrollTopFor(0.5, { scrollHeight: 8000, clientHeight: 1000 }), 3500);
});

test('a page that does not scroll has fraction 0, and a fraction past either end is clamped', () => {
  assert.equal(scrollFraction({ scrollTop: 0, scrollHeight: 500, clientHeight: 500 }), 0);
  assert.equal(scrollTopFor(2, { scrollHeight: 2000, clientHeight: 1000 }), 1000);
  assert.equal(scrollTopFor(-1, { scrollHeight: 2000, clientHeight: 1000 }), 0);
});
