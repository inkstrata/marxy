// Which lines stand in the box a cited name unfolds: the cited ones and those around them, and what is said of a file that
// ends first or a range that goes on.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { citedLines } from './unfold.ts';

const text = (n: number, end = '\n'): string => Array.from({ length: n }, (_, i) => `l${i + 1}`).join(end) + end;
const nos = (s: string, line: number, to?: number): string => citedLines(s, line, to).lines.map((l) => (l.cited ? `[${l.no}]` : `${l.no}`)).join(' ');

test('a cited line stands between two on each side, and near an end the other side has the rest', () => {
  assert.equal(nos(text(61), 12), '10 11 [12] 13 14');
  assert.equal(nos(text(5), 4), '1 2 3 [4] 5');
  assert.equal(nos(text(61), 1), '[1] 2 3 4 5');
  assert.equal(nos(text(61), 61), '57 58 59 60 [61]');
  assert.equal(nos(text(2), 2), '1 [2]');
});

test('each line keeps its words, whatever ends it', () => {
  for (const end of ['\n', '\r\n', '\r']) assert.deepEqual(citedLines(text(9, end), 5).lines.map((l) => l.text), ['l3', 'l4', 'l5', 'l6', 'l7']);
  assert.deepEqual(citedLines('a\n\n\nb', 3).lines.map((l) => l.text), ['a', '', '', 'b']);
});

test('a line the file does not reach is told with the one it ends at: a last break starts no line', () => {
  assert.deepEqual(citedLines(text(61), 88), { lines: [], ends: 61 });
  assert.deepEqual(citedLines(text(61), 62), { lines: [], ends: 61 });
  assert.deepEqual(citedLines('a\nb', 3), { lines: [], ends: 2 });
  assert.deepEqual(citedLines('', 1), { lines: [], ends: 0 });
});

test('a range is shown whole, to a bound, and as far as the file goes', () => {
  assert.equal(nos(text(61), 12, 14), '10 11 [12] [13] [14] 15 16');
  const past = citedLines(text(13), 12, 20);
  assert.equal(past.ends, 13);
  assert.deepEqual(past.lines.filter((l) => l.cited).map((l) => l.no), [12, 13]);
  const long = citedLines(text(900), 100, 400);
  assert.equal(long.goesOn, 400);
  assert.equal(long.ends, undefined);
  assert.equal(long.lines.filter((l) => l.cited).length, 40);
  assert.equal(long.lines.length, 44);
});
