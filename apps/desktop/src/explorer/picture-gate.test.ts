import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { rasterPixels } from './picture-gate.ts';

const SVG = new TextEncoder().encode('<svg width="1" height="1"></svg>');
const png = (w: number, h: number): Uint8Array => {
  const b = new Uint8Array(100);
  b.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};
const gif = (sw: number, sh: number, fw: number, fh: number, table = true, left = 0, top = 0): Uint8Array => {
  const head = [...'GIF89a'].map((c) => c.charCodeAt(0));
  const lsd = [sw & 255, sw >> 8, sh & 255, sh >> 8, table ? 0x80 : 0, 0, 0];
  const colors = table ? [0, 0, 0, 255, 255, 255] : [];
  const gce = [0x21, 0xf9, 4, 0, 0, 0, 0, 0];
  const desc = [0x2c, left & 255, left >> 8, top & 255, top >> 8, fw & 255, fw >> 8, fh & 255, fh >> 8, 0];
  return Uint8Array.from([...head, ...lsd, ...colors, ...gce, ...desc, 2, 0, 0x3b]);
};

test('a PNG is judged by its own header', () => {
  assert.equal(rasterPixels(png(30000, 30000)), 900_000_000);
  assert.equal(rasterPixels(png(10, 10)), 100);
});

test('a BMP, icon or AVIF with an SVG string in it has no readable header and is refused', () => {
  for (const magic of [[0x42, 0x4d], [0, 0, 1, 0], [0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70]]) {
    const b = new Uint8Array(200);
    b.set(magic);
    b.set(SVG, 40);
    assert.equal(rasterPixels(b), null, `${magic}`);
  }
});

test('a PNG header that is broken is refused, not read as an SVG', () => {
  const b = png(5, 5);
  b[12] = 0;
  b.set(SVG, 40);
  assert.equal(rasterPixels(b), null);
});

test('a GIF with a 1x1 screen over a 30,000 by 30,000 first frame counts the frame', () => {
  assert.equal(rasterPixels(gif(1, 1, 30000, 30000)), 900_000_000);
  assert.equal(rasterPixels(gif(1, 1, 30000, 30000, false)), 900_000_000);
  assert.equal(rasterPixels(gif(20, 20, 10, 10)), 400);
});

test('a GIF frame is counted with its offset, and each side apart from the screen', () => {
  assert.equal(rasterPixels(gif(1, 1, 1, 1, true, 29999, 29999)), 900_000_000);
  assert.equal(rasterPixels(gif(30000, 1, 1, 30000)), 900_000_000);
});

test('a GIF with no first frame in its bytes is refused', () => {
  assert.equal(rasterPixels(gif(20, 20, 10, 10).subarray(0, 24)), null);
});
