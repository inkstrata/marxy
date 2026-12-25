// The edits between two versions of a file: that they make the one of the other whatever the two hold, where they put a
// range that nobody touched, and that text pasted in is not taken for the text it resembles.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { editsBetween, throughEdits, withEdits } from './edits.ts';

const enc = new TextEncoder();
const dec = new TextDecoder();
const MS = 60_000;

/** `before` with `edits` made in it, their text taken from `after`. */
function made(before: Uint8Array, after: Uint8Array): Uint8Array {
  const out: number[] = [];
  let at = 0;
  for (const e of editsBetween(before, after, MS)) {
    assert.ok(e.start >= at && !e.unsure, 'in order, and sure');
    for (; at < e.start; at++) out.push(before[at]!);
    for (const b of after.subarray(out.length, out.length + e.inserted)) out.push(b);
    at = e.start + e.removed;
  }
  for (; at < before.length; at++) out.push(before[at]!);
  return new Uint8Array(out);
}

/** The same numbers in the same order every run. */
function numbers(seed: number): (below: number) => number {
  let x = seed;
  return (below) => ((x = (x * 48271) % 2147483647) % below);
}

test('the edits make the one of the other, for lines moved, repeated, joined and cut anywhere', () => {
  const next = numbers(7);
  const bits = ['a', 'b c', '# Notes', '', 'é ü', '{"a":1,"b":2}', 'as it was', 'x'.repeat(90)];
  const ends = ['\n', '\n', '\r\n', '\r', ' ', ''];
  for (let round = 0; round < 300; round++) {
    const units = Array.from({ length: next(400) }, () => bits[next(bits.length)]! + (next(3) === 0 ? String(next(50)) : '') + ends[next(ends.length)]!);
    const before = enc.encode(units.join(''));
    for (let n = next(8); n > 0; n--) {
      const taken = units.splice(next(units.length + 1), next(5) === 0 ? next(200) : next(3));
      if (next(2) === 0) units.splice(next(units.length + 1), 0, ...taken, 'new\n');
    }
    const after = enc.encode(units.join(''));
    assert.deepEqual(made(before, after), after);
    assert.deepEqual(withEdits(before, before, after, MS), after, 'nobody else changed it');
    assert.deepEqual(withEdits(after, before, before, MS), after, 'the reader changed nothing');
  }
});

test('many more lines pasted than are compared at once, in a file of parts alike: the text after them is found, and none is taken for theirs', () => {
  const part = (i: number): string => `## Notes\n\n- one\n- two\n\nWhat day ${i} was like.\n\n`;
  const parts = Array.from({ length: 400 }, (_, i) => part(i));
  const before = parts.join('');
  const after = [...parts.slice(0, 100), ...Array.from({ length: 150 }, (_, i) => part(1000 + i)), ...parts.slice(100, 300), 'And more.'].join('');
  const to = throughEdits(enc.encode(before), enc.encode(after), MS);
  const at = (i: number) => {
    const words = `day ${i} was`;
    const start = before.indexOf(words);
    const range = to({ start, end: start + words.length });
    return range === null || range === 'unsure' ? range : enc.encode(after).subarray(range.start, range.end);
  };
  for (const i of [0, 99, 100, 101, 250, 299]) assert.equal(dec.decode(at(i) as Uint8Array), `day ${i} was`);
  assert.equal(at(350), null, 'taken out');
});

test('what two changed apart is told apart, and where both changed the same words the reader’s stay', () => {
  const merged = (base: string, was: string, now: string): string => dec.decode(withEdits(enc.encode(base), enc.encode(was), enc.encode(now), MS)!);
  assert.equal(merged('one two three four\n', 'one 2 three four\n', 'one 2 three 4\n'), 'one two three 4\n');
  assert.equal(merged('one two three four\n', 'one 2 three four\n', 'one zwei three 4\n'), 'one zwei three 4\n');
  assert.equal(merged('a\nb\nc\n', 'a\nc\n', 'a\nmine\nc\n'), 'a\nb\nmine\nc\n', 'typed where lines were taken out: they still are');
  assert.equal(merged('a\nc\n', 'a\nb\nc\n', 'a\nc\nd\n'), 'a\nc\nd\n', 'the reader took out what was added');
  assert.equal(merged('a\nc\n', 'a\nadded by another\nc\n', 'a\nadded, I say, by another\nc\nd\n'), 'a\nc\nd\n', 'typed inside what was added: it is still added');
});
