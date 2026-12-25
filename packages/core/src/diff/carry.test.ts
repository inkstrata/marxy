import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { carriedThrough } from './carry.ts';

const bytes = (s: string): Uint8Array => new TextEncoder().encode(s);
/** The text from where `word` of `before` is said to be in `after`, to the end of its line. */
const carried = (before: string, after: string, word = 'match'): string | null => {
  const start = bytes(before.slice(0, before.indexOf(word))).length;
  const at = carriedThrough(bytes(before), bytes(after), start, start + bytes(word).length);
  return at === null ? null : new TextDecoder().decode(bytes(after).subarray(at)).split('\n')[0]!;
};

test('a place is carried through edits above it, below it and both', () => {
  const file = 'one\ntwo é\nthree\na match here\nfour\nfive\n';
  assert.equal(carried(file, `new\n${file}`), 'match here');
  assert.equal(carried(file, `${file}new\n`), 'match here');
  assert.equal(carried(file, 'one, longer\ntwo é\nthree\na match here\nfour\nfive, too\n'), 'match here');
  assert.equal(carried(file, 'zero\none\nthree\na match here\nfive\nsix\n'), 'match here');
  assert.equal(carried(file.replaceAll('\n', '\r\n'), 'x\r\ntwo é\r\nthree\r\na match here\r\nfour\r\ny\r\n'), 'match here\r');
  assert.equal(carried('one\na match', 'uno\na match\nmore'), 'match');
});

test('a place on a line that was changed is known before the change and after it, and lost where it went through', () => {
  const file = 'one\ntwo\na match here\nfour\n';
  assert.equal(carried(file, 'uno\ntwo\na match there\nfour\n'), 'match there');
  assert.equal(carried(file, 'uno\ntwo\nthe match here\nfour\nfive\n'), 'match here');
  assert.equal(carried(file, 'uno\ntwo\na mat-ch here\nfour\nfive\n'), null);
  assert.equal(carried(file, 'uno\ntwo\nfour\nfive\n'), null);
  assert.equal(carried(file, ''), null);
});

test('a line that is gone is not taken for a neighbour that opens or ends the same', () => {
  const two = 'x\nsee match in A\nsee match in B\ny\n';
  assert.equal(carried(two, 'x\nsee match in B\ny\n'), null);
  assert.equal(carried(two, 'x\nsee match in B, too\ny\n'), null);
  assert.equal(carried(two, 'x\nsee match in B\nsee match in C\ny\n'), null);
  assert.equal(carried(two, 'x\nsee match in A\ny\n'), 'match in A');
  assert.equal(carried(two, 'x\nsee match in C\nsee match in A\nsee match in B\ny\n'), 'match in A');
  const ends = 'x\nin A a match\nin B a match\ny\n';
  assert.equal(carried(ends, 'x\nin B a match\ny\n'), null);
  assert.equal(carried(ends, 'x\nin A a match\ny\n'), 'match');
  assert.equal(carried('see match in B\nsee match in A', 'see match in A'), null);
  assert.equal(carried('see match in A', 'see match in A and more\n'), 'match in A and more');
});

test('files too far apart to line up in the time give no place', () => {
  const lines = (word: string): string => Array.from({ length: 3000 }, (_, i) => `${word} ${i}\n`).join('');
  const before = bytes(`${lines('a')}match\n${lines('b')}`);
  const after = bytes(`${lines('c')}match\n${lines('d')}`);
  assert.equal(carriedThrough(before, after, bytes(lines('a')).length, bytes(lines('a')).length + 5, { budget: 0, maxMs: 0 }), null);
});
