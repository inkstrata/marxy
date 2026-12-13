// A page with no blocks (a text file shown as written is one box with no byte ranges) keeps its place as how far down the
// scroll range the reader is, and puts it back the same way.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BlockList } from '../render/post.ts';
import { currentPosition, restoreScrollToPosition, scrollShare } from './position.ts';

const none: BlockList = [];
const tall = { scrollTop: 0, clientHeight: 800, scrollHeight: 4800 };

test('a scrolled page with no blocks is read as its share of the scroll range', () => {
  const p = currentPosition({ ...tall, scrollTop: 2000 }, none, '/a.txt', 'rendered');
  assert.equal(p.byteOffset, 0);
  assert.equal(p.fraction, 0.5);
  assert.equal(p.share, true);
});

test('the top of a page with no blocks is still the start', () => {
  assert.equal(currentPosition(tall, none, '/a.txt', 'rendered').fraction, 0);
});

test('a page that does not scroll, or whose height is not known, has no share', () => {
  assert.equal(scrollShare({ scrollTop: 0, clientHeight: 800, scrollHeight: 800 }), null);
  assert.equal(scrollShare({ scrollTop: 10, clientHeight: 800 }), null);
  assert.equal(currentPosition({ scrollTop: 10, clientHeight: 800 }, none, '/a.txt', 'rendered').fraction, 0);
});

test('the share is put back as the same share of the scroll range, on a page of another height', () => {
  const scroller = { scrollTop: 0, clientHeight: 800, scrollHeight: 8800 } as HTMLElement;
  restoreScrollToPosition(scroller, none, { path: '/a.txt', byteOffset: 0, fraction: 0.5, mode: 'rendered', share: true });
  assert.equal(scroller.scrollTop, 4000);
});

test('a place read from a first block is not taken for a share, whatever the block list holds', () => {
  const scroller = { scrollTop: 0, clientHeight: 800, scrollHeight: 8800 } as HTMLElement;
  restoreScrollToPosition(scroller, none, { path: '/a.md', byteOffset: 0, fraction: 0.5, mode: 'rendered' });
  assert.equal(scroller.scrollTop, 0);
});

test('a block list still decides the place when there is one', () => {
  const blocks = [{ start: 0, top: 0, height: 1000 }, { start: 90, top: 1000, height: 1000 }] as unknown as BlockList;
  const p = currentPosition({ ...tall, scrollTop: 1000 }, blocks, '/a.md', 'rendered');
  assert.equal(p.byteOffset, 90);
});
