// The article's direction is decided from the first prose block, in bounded reading: code, front matter and math are
// passed over, every right-to-left script counts, and a huge or many-noded first block is not read whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { articleDirection } from './direction.ts';

const text = (data) => ({ nodeType: 3, data, nextSibling: null, parentNode: null, firstChild: null });
function el(tag, kids, attrs = {}, cls = '') {
  const e = { nodeType: 1, localName: tag, nextSibling: null, nextElementSibling: null, parentNode: null, firstChild: kids[0] ?? null,
    firstElementChild: kids.find((k) => k.nodeType === 1) ?? null,
    hasAttribute: (n) => n in attrs,
    matches: (sel) => sel.split(',').map((x) => x.trim()).some((x) => x === tag || (x.startsWith('.') && x.slice(1) === cls) || (x.startsWith('[') && x.slice(1, -1) in attrs)) };
  kids.forEach((k, i) => { k.parentNode = e; k.nextSibling = kids[i + 1] ?? null; });
  return e;
}
function article(blocks) {
  const a = { firstElementChild: blocks[0] ?? null };
  blocks.forEach((b, i) => { b.nextElementSibling = blocks[i + 1] ?? null; });
  return a;
}
const p = (s) => el('p', [text(s)]);

test('the first prose block with a letter sets the direction', () => {
  assert.equal(articleDirection(article([p('שלום עולם'), p('hello')])), 'rtl');
  assert.equal(articleDirection(article([p('hello'), p('שלום')])), 'ltr');
  assert.equal(articleDirection(article([p('2026 - '), p('مرحبا')])), 'rtl');
  assert.equal(articleDirection(article([])), 'ltr');
});

test('code, math and front matter are passed over; every right-to-left script counts', () => {
  const code = el('pre', [text('foo();')]);
  const fm = el('dl', [el('dt', [text('title')], { 'data-marxy-fm-key': '' })]);
  assert.equal(articleDirection(article([code, p('שלום')])), 'rtl');
  assert.equal(articleDirection(article([fm, p('שלום')])), 'rtl');
  assert.equal(articleDirection(article([el('blockquote', [code, text('مرحبا')])])), 'rtl');
  for (const letter of ['\u{1E900}', '\u{10D00}', '\u{10E80}', '\u{1E800}', 'ܐ', 'ހ', 'ߊ', 'ࠀ', 'ࡀ'])
    assert.equal(articleDirection(article([p(letter)])), 'rtl', letter.codePointAt(0).toString(16));
});

test('the reading is bounded: a huge first block, many nodes, a late block are not read to the end', () => {
  assert.equal(articleDirection(article([p(' '.repeat(2_000_000) + 'שלום')])), 'ltr');
  let visited = 0;
  const kids = Array.from({ length: 100_000 }, () => text(' '));
  const big = el('p', kids);
  kids.forEach((k, i) => {
    const next = kids[i + 1] ?? null;
    Object.defineProperty(k, 'nextSibling', { get: () => (visited++, next) });
  });
  assert.equal(articleDirection(article([big, p('שלום')])), 'ltr');
  assert.ok(visited <= 400, `${visited} nodes visited`);
  const late = Array.from({ length: 12 }, () => p('...')).concat(p('שלום'));
  assert.equal(articleDirection(article(late)), 'ltr');
});
