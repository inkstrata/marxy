// How much of a long table or a big file is drawn for paper: every row up to the bound of rows and the bound of markup.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { markupFor, PAPER_MAX_MARKUP, PAPER_MAX_ROWS } from './paper-rows.ts';

test('every row is drawn, in order, up to the most rows a print can bear', () => {
  assert.deepEqual(markupFor(3, (k) => `<${k}>`), { html: '<0><1><2>', drawn: 3 });
  assert.deepEqual(markupFor(0, () => 'x'), { html: '', drawn: 0 });
  assert.equal(markupFor(PAPER_MAX_ROWS, () => 'x').drawn, PAPER_MAX_ROWS);
  assert.equal(markupFor(PAPER_MAX_ROWS + 1, () => 'x').drawn, PAPER_MAX_ROWS);
});

test('very wide rows stop at the bound of markup, and no more of the file is read than is drawn', () => {
  let read = 0;
  const wide = 'x'.repeat(PAPER_MAX_MARKUP / 4);
  assert.equal(markupFor(1_000_000, () => (read++, wide)).drawn, 4);
  assert.equal(read, 5);
  assert.equal(markupFor(2, () => 'x'.repeat(PAPER_MAX_MARKUP + 1)).drawn, 1, 'a first row past the bound is still drawn');
});
