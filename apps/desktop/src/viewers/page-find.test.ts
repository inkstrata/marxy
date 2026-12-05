// The marks page find registers, with a match count far past what a spread call can carry.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { paintMarks } from './page-find.ts';

class FakeHighlight extends Set<unknown> {
  priority = 0;
  constructor(...ranges: unknown[]) {
    // Like the engine, whose spread of tens of thousands of arguments throws.
    if (ranges.length > 30_000) throw new RangeError('Maximum call stack size exceeded');
    super(ranges);
  }
}

test('70,000 matches are marked without a RangeError, the current one apart', () => {
  const found = Array.from({ length: 70_000 }, (_, i) => ({ i }) as unknown as Range);
  const set = new Map<string, FakeHighlight>();
  const reg = { set: (n: string, h: unknown) => void set.set(n, h as FakeHighlight), delete: (n: string) => set.delete(n) };
  paintMarks(reg, FakeHighlight as never, found, 5);
  const sizes = [...set.entries()].map(([n, h]) => [n.length > 0, h.size, h.priority]);
  assert.equal(set.size, 2);
  assert.deepEqual(sizes.map((s) => s[1]).sort((a, b) => (a as number) - (b as number)), [1, 69_999]);
  paintMarks(reg, FakeHighlight as never, [], -1);
  assert.equal(set.size, 0);
});
