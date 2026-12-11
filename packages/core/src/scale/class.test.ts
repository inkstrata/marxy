import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEAVY_BLOCKS, HEAVY_BYTES, HEAVY_NODES, HUGE_BYTES, LONG_LINE_BYTES, hasLongLine, scaleClass, scaleNoticeOnce, scaleNoticeText, scaleTraits } from './class.ts';
import type { ScaleRecord } from './record.ts';

const rec = (over: Partial<ScaleRecord> = {}): ScaleRecord => {
  const bytes = over.bytes ?? 1000;
  return { bytes, lines: Math.ceil(bytes / 40), longestLine: 40, ...over };
};

test('a small file is normal, with or without a parse', () => {
  assert.equal(scaleClass(rec()), 'normal');
  assert.equal(scaleClass(rec({ blocks: 10, predictedNodes: 300 })), 'normal');
  assert.deepEqual(scaleTraits(rec()), { class: 'normal', why: null, longLine: false });
});

test('bytes hold the line before there is a parse: heavy from 1 MiB, huge from 5 MiB', () => {
  assert.equal(scaleClass(rec({ bytes: HEAVY_BYTES - 1 })), 'normal');
  assert.deepEqual(scaleTraits(rec({ bytes: HEAVY_BYTES })), { class: 'heavy', why: 'bytes', longLine: false });
  assert.equal(scaleClass(rec({ bytes: HUGE_BYTES - 1 })), 'heavy');
  assert.equal(scaleClass(rec({ bytes: HUGE_BYTES })), 'huge');
  assert.equal(HUGE_BYTES, 5_242_880);
});

test('a small file with many blocks or many predicted nodes is heavy', () => {
  assert.equal(scaleClass(rec({ blocks: HEAVY_BLOCKS - 1 })), 'normal');
  assert.deepEqual(scaleTraits(rec({ blocks: HEAVY_BLOCKS })), { class: 'heavy', why: 'blocks', longLine: false });
  assert.equal(scaleClass(rec({ blocks: 10, predictedNodes: HEAVY_NODES - 1 })), 'normal');
  assert.deepEqual(scaleTraits(rec({ blocks: 10, predictedNodes: HEAVY_NODES })), { class: 'heavy', why: 'nodes', longLine: false });
});

test('a long line is its own trigger and does not change the class', () => {
  assert.equal(hasLongLine(rec({ bytes: 20_000, lines: 2, longestLine: LONG_LINE_BYTES })), true, 'a mean past 1,000 in a file past 10,000 bytes');
  assert.equal(hasLongLine(rec({ bytes: 500_000, lines: 1000, longestLine: LONG_LINE_BYTES })), false, 'exactly 10,000 and a mean of 500');
  assert.equal(hasLongLine(rec({ bytes: 500_000, lines: 1000, longestLine: LONG_LINE_BYTES + 1 })), true);
  assert.equal(hasLongLine(rec({ bytes: 900, lines: 1, longestLine: 900 })), false, 'a short file is never a long-line file');
  assert.deepEqual(scaleTraits(rec({ bytes: 30_000, lines: 3, longestLine: 20_000 })), { class: 'normal', why: null, longLine: true });
});

test('the notice says nothing for a normal file or when nothing is turned down', () => {
  assert.equal(scaleNoticeText(rec(), ['colour']), null);
  assert.equal(scaleNoticeText(rec({ bytes: HUGE_BYTES }), []), null);
});

test('the notice names the cause and lists what is off', () => {
  assert.equal(scaleNoticeText(rec({ bytes: 6 * 1024 * 1024 }), ['colour']), 'This is a huge file (6.0 MB), so colour is turned down.');
  assert.equal(
    scaleNoticeText(rec({ bytes: 2 * 1024 * 1024 }), ['colour', 'the outline', 'word counts']),
    'This is a heavy file (2.0 MB), so colour, the outline and word counts are turned down.',
  );
  assert.equal(
    scaleNoticeText(rec({ bytes: 30_000, lines: 3, longestLine: 20_000 }), ['colour', 'wrapping']),
    'This file has a very long line (20,000 bytes), so colour and wrapping are turned down.',
  );
});

test('a notice is said once for a document, again only for a higher class or a new long line', () => {
  const once = scaleNoticeOnce();
  const heavy = rec({ bytes: 2 * 1024 * 1024 });
  const huge = rec({ bytes: 6 * 1024 * 1024 });
  assert.equal(once.take('a.md', rec(), ['colour']), null);
  assert.notEqual(once.take('a.md', heavy, ['colour']), null);
  assert.equal(once.take('a.md', heavy, ['colour']), null, 'not twice');
  assert.equal(once.take('a.md', rec(), ['colour']), null);
  assert.equal(once.take('a.md', heavy, ['colour']), null, 'shrinking and growing back is not news');
  assert.notEqual(once.take('a.md', huge, ['colour']), null, 'a higher class is');
  assert.notEqual(once.take('b.md', heavy, ['colour']), null, 'another document has its own');
  const long = rec({ bytes: 30_000, lines: 3, longestLine: 20_000 });
  assert.notEqual(once.take('c.md', long, ['colour']), null);
  assert.equal(once.take('c.md', long, ['colour']), null);
  once.forget('c.md');
  assert.notEqual(once.take('c.md', long, ['colour']), null, 'closing the document forgets it');
  assert.equal(once.take('d.md', huge, []), null, 'nothing turned down, nothing said, and nothing recorded');
  assert.notEqual(once.take('d.md', huge, ['colour']), null);
});

test('a file of 5,000 bytes in two lines is not a long-line file; the size guard holds', () => {
  assert.equal(hasLongLine({ bytes: 5_000, lines: 2, longestLine: 2_500 }), false);
  assert.equal(hasLongLine({ bytes: 10_001, lines: 2, longestLine: 5_001 }), true);
});

test('a heavy file that gains a long line is told again, in a sentence that names the line', () => {
  const once = scaleNoticeOnce();
  const heavy = rec({ bytes: 2 * 1024 * 1024 });
  const heavyLong = rec({ bytes: 2 * 1024 * 1024, longestLine: 50_000 });
  const first = once.take('a', heavy, ['colour']);
  const second = once.take('a', heavyLong, ['colour']);
  assert.notEqual(second, null);
  assert.notEqual(second, first);
  assert.match(second!, /heavy file \(2\.0 MB\) with a very long line \(50,000 bytes\)/);
  assert.equal(once.take('a', heavyLong, ['colour']), null, 'and once');
});

test('huge, then heavy with a long line, does not announce huge twice, and the long line stays said', () => {
  const once = scaleNoticeOnce();
  const huge = rec({ bytes: 6 * 1024 * 1024 });
  const heavyLong = rec({ bytes: 2 * 1024 * 1024, longestLine: 50_000 });
  assert.notEqual(once.take('a', huge, ['colour']), null);
  assert.notEqual(once.take('a', heavyLong, ['colour']), null, 'the long line is news');
  assert.equal(once.take('a', huge, ['colour']), null, 'huge was said, and the class was not lowered by the step between');
  assert.equal(once.take('a', heavyLong, ['colour']), null, 'the long line was said and stays said');
});

test('the long line stays said when a higher class is announced after it', () => {
  const once = scaleNoticeOnce();
  const heavyLong = rec({ bytes: 2 * 1024 * 1024, longestLine: 50_000 });
  const huge = rec({ bytes: 6 * 1024 * 1024 });
  assert.notEqual(once.take('a', heavyLong, ['colour']), null);
  assert.notEqual(once.take('a', huge, ['colour']), null);
  assert.equal(once.take('a', heavyLong, ['colour']), null);
});
