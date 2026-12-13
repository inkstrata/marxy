// The text index for Rendered find.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { buildTextIndex, findAll } from '../src/find/text-index.ts';

test("buildTextIndex(['foo ', 'bar baz']) locates 'bar' at piece 1 offset 0", () => {
  const index = buildTextIndex(['foo ', 'bar baz']);
  assert.equal(index.text, 'foo bar baz');
  const [m] = findAll(index, /bar/g);
  assert.deepEqual(index.locate(m.start), { piece: 1, offset: 0 });
  assert.deepEqual(index.locate(m.end), { piece: 1, offset: 3 });
});

test("a match 'o b' spanning a piece boundary reports both ends in the right pieces", () => {
  const index = buildTextIndex(['foo ', 'bar baz']);
  const [m] = findAll(index, /o b/g);
  assert.deepEqual(index.locate(m.start), { piece: 0, offset: 2 });
  assert.deepEqual(index.locate(m.end), { piece: 1, offset: 1 });
});

test('a boundary inside a word is not a space', () => {
  const index = buildTextIndex(['hel', 'lo']);
  assert.equal(findAll(index, /hello/g).length, 1);
});

test('the end of the text locates at the end of the last piece; empty pieces are skipped', () => {
  const index = buildTextIndex(['', 'ab', '', 'cd', '']);
  assert.deepEqual(index.locate(4), { piece: 3, offset: 2 });
  assert.deepEqual(index.locate(2), { piece: 3, offset: 0 });
  assert.deepEqual(index.locate(0), { piece: 1, offset: 0 });
  assert.deepEqual(buildTextIndex([]).locate(3), { piece: 0, offset: 0 });
});

test('findAll is non-overlapping, skips empty matches and ignores lastIndex and a missing g flag', () => {
  const index = buildTextIndex(['aaaa']);
  assert.deepEqual(findAll(index, /aa/g), [{ start: 0, end: 2 }, { start: 2, end: 4 }]);
  assert.deepEqual(findAll(index, /x*/g), []);
  assert.deepEqual(findAll(buildTextIndex(['abx']), /x*/g), [{ start: 2, end: 3 }]);
  const re = /a/;
  re.lastIndex = 3;
  assert.equal(findAll(index, re).length, 4);
  const g = /a/g;
  g.lastIndex = 3;
  assert.equal(findAll(index, g).length, 4);
});

test('offsets are UTF-16 code units, as the DOM counts them', () => {
  const index = buildTextIndex(['\u{1F600}', 'x']);
  const [m] = findAll(index, /x/gu);
  assert.equal(m.start, 2);
  assert.deepEqual(index.locate(m.start), { piece: 1, offset: 0 });
});

test("two panes' pieces are independent: no module state", () => {
  const a = buildTextIndex(['one two']);
  const b = buildTextIndex(['x', 'y', 'z']);
  assert.equal(a.text, 'one two');
  assert.deepEqual(b.locate(2), { piece: 2, offset: 0 });
  assert.deepEqual(a.locate(4), { piece: 0, offset: 4 });
});

test('findAll over 200 KB with a one-character query finds every match; the time is recorded', (t) => {
  const index = buildTextIndex(Array.from({ length: 2000 }, () => 'abcdefghij'.repeat(10)));
  assert.equal(index.text.length, 200_000);
  const t0 = performance.now();
  const spans = findAll(index, /a/g);
  const ms = performance.now() - t0;
  t.diagnostic(`findAll, 200 KB, one-character query: ${ms.toFixed(2)} ms`);
  assert.equal(spans.length, 20_000);
});

test('a typed space never matches across two blocks, and still matches a line break inside one', async () => {
  const { buildPageIndex } = await import('../src/find/text-cache.ts');
  const { compileQuery } = await import('../src/find/query.ts');
  const index = buildPageIndex(['A heading', '', 'The next paragraph', 'wrapped\nphrase here']);
  assert.deepEqual(findAll(index, compileQuery('heading The')), [], 'a heading into the next paragraph is not a phrase');
  assert.deepEqual(findAll(index, compileQuery('headingThe')), [], 'and is not one word either');
  assert.equal(findAll(index, compileQuery('next paragraph')).length, 1, 'a phrase inside one block is found');
  const wrapped = findAll(index, compileQuery('wrapped phrase'));
  assert.equal(wrapped.length, 1, 'a line break inside a block still matches a space');
  assert.deepEqual(index.locate(wrapped[0].start), { block: 3, offset: 0 });
  assert.deepEqual(index.locate(wrapped[0].end, true), { block: 3, offset: 'wrapped\nphrase'.length });
  const last = findAll(index, compileQuery('phrase here'))[0];
  assert.deepEqual(index.locate(last.end, true), { block: 3, offset: 'wrapped\nphrase here'.length }, 'a match at the end of the page ends in its text');
  assert.equal(index.count, 4);
});

test("a reader's own pattern never matches the block separator, and a match never crosses one", async () => {
  const { buildPageIndex } = await import('../src/find/text-cache.ts');
  const index = buildPageIndex(['abc', 'de', 'fghi']);
  const count = (re) => findAll(index, re).length;
  assert.equal(count(/./g), 9, 'one match per character on the page, none on a separator');
  assert.equal(count(/\W/g), 0);
  assert.equal(count(/[^a]/g), 8);
  assert.equal(count(/\0/g), 0, 'NUL is the separator, not text');
  const two = buildPageIndex(['A heading', 'The next', 'ag', 'Tx']);
  for (const re of [/heading.The/g, /g\WT/g, /heading(?=.T)/g, /(?<=g.)The/g, /(?<=heading\W)The/g, /next.ag/g, /g.T/g]) {
    assert.deepEqual(findAll(two, re), [], `${re} could only match across blocks`);
  }
  assert.equal(findAll(two, /heading(?=$)/g).length, 1, 'a lookahead sees the block edge as the end');
  assert.equal(findAll(two, /T/g).length, 2, 'a plain match in each block is found');
  assert.deepEqual(findAll(index, /b.+/g).map((s) => index.text.slice(s.start, s.end)), ['bc'], 'the run stops at the block edge');
  assert.deepEqual(findAll(index, /[^a]+/g).map((s) => index.text.slice(s.start, s.end)), ['bc', 'de', 'fghi'], 'a run is found in each block');
  const last = findAll(index, /i/g)[0];
  assert.deepEqual(index.locate(last.end, true), { block: 2, offset: 4 });
  assert.deepEqual(index.locate(index.text.length, true), { block: 2, offset: 4 }, 'the end of the page is the end of the last block, not past it');
  assert.deepEqual(index.locate(index.text.length), { block: 2, offset: 4 });
});

test('a NUL the file holds is text and still matches', async () => {
  const { buildPageIndex } = await import('../src/find/text-cache.ts');
  const index = buildPageIndex(['a\0b', 'cd']);
  assert.deepEqual(findAll(index, /\0/g), [{ start: 1, end: 2 }]);
  assert.equal(findAll(index, /./g).length, 5);
});
