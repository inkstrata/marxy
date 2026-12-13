// Exposure times under a second read as 1/n only when they really are a fraction; 0.6 s is not 1/2 s.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readExif } from './image-facts.ts';

/** A little-endian TIFF whose Exif block holds only an exposure time of `num`/`den`. */
function tiff(num: number, den: number): Uint8Array {
  const b = new Uint8Array(52);
  const v = new DataView(b.buffer);
  b.set([0x49, 0x49], 0);
  v.setUint16(2, 42, true);
  v.setUint32(4, 8, true);
  v.setUint16(8, 1, true);
  v.setUint16(10, 0x8769, true);
  v.setUint16(12, 4, true);
  v.setUint32(14, 1, true);
  v.setUint32(18, 26, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 0x829a, true);
  v.setUint16(30, 5, true);
  v.setUint32(32, 1, true);
  v.setUint32(36, 44, true);
  v.setUint32(44, num, true);
  v.setUint32(48, den, true);
  return b;
}

const exposure = (n: number, d: number): string | undefined => readExif(tiff(n, d)).exif?.exposure;

test('an exposure that is not 1/n reads as seconds', () => {
  assert.equal(exposure(6, 10), '0.6 s');
  assert.equal(exposure(8, 10), '0.8 s');
  assert.equal(exposure(67, 100), '0.67 s');
  assert.equal(exposure(33, 1000), '0.033 s');
  assert.equal(exposure(2, 1), '2 s');
});

test('a true fraction still reads as 1/n', () => {
  assert.equal(exposure(1, 125), '1/125 s');
  assert.equal(exposure(1, 2), '1/2 s');
  assert.equal(exposure(1, 3), '1/3 s');
});
