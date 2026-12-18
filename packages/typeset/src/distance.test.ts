// The order the background sets in: nearest the reading line, the way the reader is going counting for more.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEAST_REACH, WORK_UNITS, gridDistance, nearestRun, unpromptedReach, type Box } from './distance.ts';

/** Blocks of `h` px stacked from 0, named by index. */
const stack = (n: number, h = 20): Box[] => Array.from({ length: n }, (_, i) => ({ top: i * h, bottom: (i + 1) * h }));

test('distance is in grid units and zero where the box meets the band', () => {
  assert.equal(gridDistance({ top: 100, bottom: 120 }, { top: 0, bottom: 50 }, 10), 5);
  assert.equal(gridDistance({ top: 0, bottom: 20 }, { top: 40, bottom: 90 }, 10), 2);
  assert.equal(gridDistance({ top: 30, bottom: 60 }, { top: 40, bottom: 90 }, 10), 0);
});

test('with no direction the run grows outward from the band, a tie going down', () => {
  const boxes = stack(40);
  const run = nearestRun(boxes, 5, (b) => b, { top: 400, bottom: 500 }, 0, 10);
  // Blocks 20..24 stand in the band, all at distance 0, and a tie goes down.
  assert.deepEqual([run.start, run.end], [20, 25]);
  assert.equal(run.picked.length, 5);
});

test('the direction of the scroll counts a block ahead at half its distance', () => {
  const boxes = stack(60);
  const band = { top: 600, bottom: 600 };
  const down = nearestRun(boxes, 9, (b) => b, band, 1, 10);
  const up = nearestRun(boxes, 9, (b) => b, band, -1, 10);
  const below = (r: typeof down): number => r.picked.filter((b) => boxes.indexOf(b) >= 30).length;
  assert.ok(below(down) > below(up), `${below(down)} below going down, ${below(up)} going up`);
  assert.ok(below(down) >= 6, `${below(down)} of 9 ahead`);
});

test('distance is by height, not by how many blocks lie between', () => {
  // One tall block above the band, many short ones below: the short ones are nearer by pixels.
  const boxes: Box[] = [{ top: 0, bottom: 400 }, ...Array.from({ length: 20 }, (_, i): Box => ({ top: 500 + i * 10, bottom: 510 + i * 10 }))];
  const run = nearestRun(boxes, 3, (b) => b, { top: 520, bottom: 520 }, 0, 10);
  assert.ok(!run.picked.includes(boxes[0]!));
});

test('a block with no box rides along with its neighbour', () => {
  const boxes: (Box | null)[] = [...stack(10), null, null, ...stack(10).map((b) => ({ top: b.top + 220, bottom: b.bottom + 220 }))];
  const run = nearestRun(boxes, boxes.length, (b) => b, { top: 100, bottom: 120 }, 0, 10);
  assert.equal(run.picked.length, boxes.length);
});

test('an empty queue or a count of nothing picks nothing', () => {
  assert.deepEqual(nearestRun([], 5, (b: Box) => b, { top: 0, bottom: 10 }, 0, 10).picked, []);
  assert.deepEqual(nearestRun(stack(3), 0, (b) => b, { top: 0, bottom: 10 }, 0, 10).picked, []);
});

test('picking does not read every block of a long page', () => {
  const boxes = stack(10_000);
  let reads = 0;
  nearestRun(boxes, 8, (b) => (reads++, b), { top: 100_000, bottom: 100_900 }, 1, 10);
  assert.ok(reads < 80, `${reads} reads`);
});

test('the reach of the background shrinks as a page gets denser and never below the least', () => {
  assert.equal(unpromptedReach(10_000), WORK_UNITS / 10_000);
  assert.ok(unpromptedReach(20_000) > unpromptedReach(100_000));
  assert.equal(unpromptedReach(1e12), LEAST_REACH);
});
