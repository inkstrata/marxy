import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sizeTitle, sizeWords } from './size.ts';

test('a size is said in binary units, one decimal that is dropped when it is zero', () => {
  assert.equal(sizeWords(0), '0 bytes');
  assert.equal(sizeWords(1), '1 byte');
  assert.equal(sizeWords(418), '418 bytes');
  assert.equal(sizeWords(1024), '1 KB');
  assert.equal(sizeWords(49_152), '48 KB');
  assert.equal(sizeWords(33_057), '32.3 KB');
  assert.equal(sizeWords(5_347_738), '5.1 MB');
  assert.equal(sizeWords(2_147_483_648), '2 GB');
});

test('the unit is chosen after rounding, so a carry never reads 1024.0', () => {
  assert.equal(sizeWords(1024 * 1024 - 1), '1 MB');
  assert.equal(sizeWords(1024 * 1024 * 1024 - 1), '1 GB');
  assert.equal(sizeWords(1024 ** 4 - 1), '1 TB');
  assert.equal(sizeWords(1024 * 1024 - 100), '1023.9 KB');
  assert.equal(sizeWords(1024 ** 5), '1024 TB');
});

test('the exact count is the tooltip', () => {
  assert.equal(sizeTitle(49_152), '49,152 bytes');
  assert.equal(sizeTitle(1), '1 byte');
});

test('a number that is no size reads as a dash, never NaN or a negative', () => {
  for (const bad of [Number.NaN, -1, Number.POSITIVE_INFINITY]) {
    assert.equal(sizeWords(bad), '\u2014');
    assert.equal(sizeTitle(bad), '\u2014');
  }
});
