import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { columnCap, sheetWidth } from './on-paper.ts';

test('columnCap takes what is missing from the widest columns, and nothing where all have room', () => {
  assert.equal(columnCap([40, 60, 900], 400), 300, 'the address alone gives way');
  assert.equal(columnCap([40, 500, 900], 400), 180, 'the two wide ones share what the narrow one leaves');
  assert.equal(columnCap([100, 100, 100, 100], 200), 50);
  assert.equal(columnCap([40, 60], 400), Infinity);
});

test('sheetWidth is what a sheet has between its margins, in whole CSS px', () => {
  assert.equal(sheetWidth('A4', 18), 656);
  assert.equal(sheetWidth('Letter', 18), 678);
});
