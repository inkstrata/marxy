// The geometry table's pure rules: searching records by top and by byte, the window a position is read from, the
// search outward from a guess, and settling the byte model's heights against the page after blocks changed size or
// margins moved, counted in reads.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createByteModel, type ByteModel } from './byte-model.ts';
import { firstPastFrom, recordIndexAtByte, recordIndexAtY, recordWindow, settleUnits, type GeometryBox } from './geometry.ts';

/** A page: blocks of the given heights, `gap` px apart. */
function page(heights: readonly number[], gap = 10): GeometryBox[] {
  const out: GeometryBox[] = [];
  let top = 0;
  for (const height of heights) {
    out.push({ top, height });
    top += height + gap;
  }
  return out;
}

/** The real tops of a page whose records are `heights` units tall, as `settleUnits` reads them: `tops[i]`, and the end at `count`. */
function realTops(heights: readonly number[]): number[] {
  const tops = [0];
  for (const h of heights) tops.push(tops[tops.length - 1]! + h);
  return tops;
}

/** A reader of `tops` that counts its reads. */
function reading(tops: readonly number[]): { topAt: (i: number) => number; reads: () => number } {
  let reads = 0;
  return {
    topAt: (i) => {
      reads += 1;
      return tops[Math.min(i, tops.length - 1)]!;
    },
    reads: () => reads,
  };
}

/** A model whose records are measured at `heights`. */
const measured = (heights: readonly number[]): ByteModel => createByteModel(heights.map((units) => ({ kind: 'paragraph' as const, bytes: 10, units })));

const heightsOf = (m: ByteModel): number[] => Array.from({ length: m.count }, (_, i) => m.record(i).units);

test('the record at a y is the first whose bottom is below it, the gap before a block counting as that block', () => {
  const boxes = page([100, 50, 200]);
  assert.equal(recordIndexAtY(boxes, 0), 0);
  assert.equal(recordIndexAtY(boxes, 100), 0, 'the bottom edge is still inside');
  assert.equal(recordIndexAtY(boxes, 105), 1, 'in the gap: the block below');
  assert.equal(recordIndexAtY(boxes, 170), 2);
  assert.equal(recordIndexAtY(boxes, 10_000), 2, 'past the end: the last');
  assert.equal(recordIndexAtY([], 5), 0);
});

test('the record holding a byte is the last starting at or before it; a rangeless record answers its neighbour', () => {
  const starts = [0, 40, 40, 90, 200];
  const at = (b: number): number => recordIndexAtByte(starts.length, (i) => starts[i]!, b);
  assert.equal(at(0), 0);
  assert.equal(at(39), 0);
  assert.equal(at(40), 2, 'a rangeless record after a ranged one takes its start and is the later of the two');
  assert.equal(at(150), 3);
  assert.equal(at(5000), 4);
  assert.equal(recordIndexAtByte(0, () => 0, 10), 0);
});

test('the window reaches past records with no inner blocks to one that has some on each side', () => {
  const inner = [true, false, false, true, true, false, true];
  assert.deepEqual(recordWindow(inner.length, 3, (i) => inner[i]!), [0, 4]);
  assert.deepEqual(recordWindow(inner.length, 4, (i) => inner[i]!), [3, 6]);
  assert.deepEqual(recordWindow(inner.length, 0, (i) => inner[i]!), [0, 3]);
  assert.deepEqual(recordWindow(inner.length, 3, () => false, 2), [1, 5], 'reach bounds it');
  assert.deepEqual(recordWindow(0, 0, () => true), [0, -1]);
});

test('the first index past a line is found from a guess in a few calls, near or far, and the same as a scan', () => {
  const bottoms = Array.from({ length: 5000 }, (_, i) => (i + 1) * 3);
  for (const y of [0, 1, 2, 3, 299, 300, 7_000, 14_999, 15_000, 20_000]) {
    const want = bottoms.findIndex((b) => b > y);
    for (const guess of [0, 100, 2500, 4999, want < 0 ? 4999 : want]) {
      let calls = 0;
      const got = firstPastFrom(guess, bottoms.length, (i) => {
        calls += 1;
        return bottoms[i]! > y;
      });
      assert.equal(got, want < 0 ? bottoms.length : want, `y ${y} from ${guess}`);
      assert.ok(calls <= 2 * Math.ceil(Math.log2(bottoms.length)) + 3, `${calls} calls for y ${y} from ${guess}`);
    }
  }
  let calls = 0;
  firstPastFrom(700, bottoms.length, (i) => {
    calls += 1;
    return bottoms[i]! > 2101;
  });
  assert.ok(calls <= 3, `a right guess costs ${calls} calls`);
  assert.equal(firstPastFrom(3, 0, () => true), 0);
});

test('one record grows: it is read and measured, everything below moves with no read of its own', () => {
  const heights = Array.from({ length: 1000 }, () => 3);
  const m = measured(heights);
  heights[500] = 7;
  const r = reading(realTops(heights));
  const s = settleUnits(m, [500], r.topAt, 999);
  assert.deepEqual(heightsOf(m), heights);
  assert.equal(m.topUnits(999), realTops(heights)[999]);
  // The record's two tops, then the end checked once.
  assert.equal(r.reads(), 3);
  assert.equal(s.changed, 1);
  assert.equal(s.whole, false);
});

test('a margin change with no size change anywhere is found by halving from the end, and moves everything after it', () => {
  const heights = Array.from({ length: 1000 }, () => 3);
  const m = measured(heights);
  // A theme rule puts a line more above record 731 and two more above record 900: the records before them get taller.
  const live = heights.slice();
  live[730] += 1;
  live[899] += 2;
  const r = reading(realTops(live));
  const s = settleUnits(m, [], r.topAt, 999);
  assert.deepEqual(heightsOf(m), live);
  assert.equal(s.changed, 2);
  assert.ok(r.reads() <= 3 * (2 + 2 * Math.ceil(Math.log2(1000))), `${r.reads()} reads`);
});

test('a margin change below a record that grew is found too', () => {
  const heights = Array.from({ length: 300 }, () => 3);
  const m = measured(heights);
  const live = heights.slice();
  live[10] = 6;
  live[199] = 5;
  settleUnits(m, [10], reading(realTops(live)).topAt, 299);
  assert.deepEqual(heightsOf(m), live);
});

test('two margin changes that cancel out leave the end agreeing: a report below them finds them from its own top', () => {
  const heights = Array.from({ length: 1000 }, () => 3);
  const m = measured(heights);
  // A line more above record 201 and a line less above record 801: the end of the page is where it was.
  const live = heights.slice();
  live[200] += 1;
  live[800] -= 1;
  live[500] = 5;
  const r = reading(realTops(live));
  settleUnits(m, [500], r.topAt, 999);
  for (const i of [0, 200, 201, 500, 501, 800, 801, 1000]) assert.equal(m.topUnits(i), realTops(live)[i], `record ${i}`);
  assert.ok(r.reads() <= 3 + 2 * 2 * Math.ceil(Math.log2(1000)), `${r.reads()} reads`);
});

test('heights are differences of rounded tops: no rounding piles up down a long page', () => {
  // Every block is 1.4 units: rounded alone each would be 1, and record 4,999 would sit 2,000 units too high.
  const count = 5000;
  const tops = Array.from({ length: count + 1 }, (_, i) => Math.round(i * 1.4));
  const m = createByteModel(Array.from({ length: count }, () => ({ kind: 'paragraph' as const, bytes: 10 })));
  settleUnits(m, Array.from({ length: count }, (_, i) => i), (i) => tops[i]!, count - 1);
  for (const i of [0, 1, 2, 777, 4999, 5000]) assert.equal(m.topUnits(i), tops[i], `record ${i}`);
});

test('records past the last one in the page keep their estimates; a record that draws nothing is 0 tall', () => {
  const m = createByteModel([
    { kind: 'paragraph', bytes: 160 },
    { kind: 'paragraph', bytes: 30 },
    { kind: 'paragraph', bytes: 160 },
    { kind: 'paragraph', bytes: 400 },
  ]);
  const estimate = m.record(3).units;
  // Record 1 (a link definition, say) drew nothing: its top is the next record's.
  const tops = [0, 5, 5, 9];
  settleUnits(m, [0, 1, 2], (i) => tops[i]!, 2);
  assert.deepEqual(heightsOf(m), [5, 0, 4, estimate]);
  assert.equal(m.record(3).measured, false);
});

test('a new grid unit (every height changes): it gives up halving and measures every record in the page once', () => {
  const heights = Array.from({ length: 400 }, (_, i) => 2 + (i % 3));
  const m = measured(heights);
  const live = heights.map((h) => h * 2);
  const r = reading(realTops(live));
  const s = settleUnits(m, [], r.topAt, 399);
  assert.deepEqual(heightsOf(m), live);
  assert.equal(s.whole, true);
  assert.ok(r.reads() < 400 * 2 + 33 * (2 + Math.ceil(Math.log2(400))), `${r.reads()} reads`);
});

test('nothing changed: one read, nothing set', () => {
  const heights = Array.from({ length: 100 }, () => 3);
  const m = measured(heights);
  const r = reading(realTops(heights));
  const s = settleUnits(m, [], r.topAt, 99);
  assert.equal(r.reads(), 1);
  assert.equal(s.changed, 0);
});

test('an empty model or nothing in the page: nothing read', () => {
  const r = reading([0]);
  assert.deepEqual(settleUnits(createByteModel(), [0], r.topAt, 0), { reads: 0, changed: 0, whole: false });
  assert.deepEqual(settleUnits(measured([3, 3]), [0], r.topAt, -1), { reads: 0, changed: 0, whole: false });
  assert.equal(r.reads(), 0);
});
