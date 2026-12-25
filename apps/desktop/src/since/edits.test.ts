// The edits between two versions of a file: that they make the one of the other whatever the two hold, where they put a
// range that nobody touched, and that text pasted in is not taken for the text it resembles.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { changedPlaces } from '@marxy/core';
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

test('several changes of another program and of the reader, lines apart, in every kind of line ending: each is known for whose it is', () => {
  const next = numbers(11);
  let theirsSeen = 0;
  for (let round = 0; round < 400; round++) {
    const end = ['\n', '\r\n', '\r'][round % 3]!;
    const base = Array.from({ length: 24 + next(60) }, (_, i) => (next(5) === 0 ? '' : `Line ${i} of the é plan.`));
    const was = [...base];
    // Four lines apart at the least, and on a blank line as well as any; one in three is the program's.
    const now: string[][] = base.map((line) => [line]);
    for (let i = 3 + next(4); i < base.length - 2; i += 4 + next(9)) {
      if (next(3) === 0) now[i] = [(was[i] = `Theirs ${i}`)];
      else now[i] = [[`Mine ${i}`], [], [base[i]!, `Mine, ${i} more`, '']][next(3)]!;
    }
    const bytes = (lines: readonly string[]): Uint8Array => enc.encode(lines.join(end) + end);
    const lines = now.flat();
    const theirs = lines.filter((line) => line.startsWith('Theirs'));
    // The reader moves a line of their own a long way.
    if (round % 2 === 0 && lines.length > 30) lines.splice(lines.length - 2, 0, ...lines.splice(0, 1));
    const [a, b, c] = [bytes(base), bytes(was), bytes(lines)] as const;
    const to = throughEdits(b, c, MS);
    const at = changedPlaces(a, b)!.places.map((p) => to(p));
    // Two with nothing but blank lines between them are one place.
    const words = (ranges: readonly ReturnType<typeof to>[]): string[] =>
      ranges.flatMap((r) => (r === null || r === 'unsure' ? [String(r)] : dec.decode(c.subarray(r.start, r.end)).split(/[\r\n]+/)));
    assert.deepEqual(words(at), theirs, `round ${round}: where they are among the reader's`);
    assert.deepEqual(words(changedPlaces(withEdits(a, b, c, MS)!, c)!.places), theirs, `round ${round}: after a save`);
    theirsSeen += theirs.length;
  }
  assert.ok(theirsSeen > 400, String(theirsSeen));
});

test('another program writes on a blank line, with one more blank line below: a line the reader wrote between the two is not part of that', () => {
  const lines = (change: Record<number, string>): Uint8Array => enc.encode(Array.from({ length: 40 }, (_, i) => `${change[i] ?? (i === 15 || i === 27 ? '' : `Line ${i} as it was.`)}\r`).join(''));
  const theirs = { 9: 'Theirs, a', 15: 'Theirs, b', 30: 'Theirs, c' };
  assert.deepEqual(withEdits(lines({}), lines(theirs), lines({ ...theirs, 18: 'Mine.' }), MS), lines({ 18: 'Mine.' }));
});
