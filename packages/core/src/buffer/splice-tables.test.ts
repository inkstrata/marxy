// A splice makes its buffer's text, offset table and line endings from the buffer before it, decoding only around the
// edit. These tests hold the result equal to a buffer made from the new bytes whole, unit for unit and offset for offset,
// for files that are not UTF-8, that end lines in CRLF or bare CR, and that start with a byte-order mark.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byteToUtf16, createBuffer, fromText, splice, type Buffer } from './buffer.ts';
import { sourceTextOf } from './source-text.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const join = (...parts: (string | number[] | Uint8Array)[]): Uint8Array => {
  const chunks = parts.map((p) => (typeof p === 'string' ? enc(p) : p instanceof Uint8Array ? p : Uint8Array.from(p)));
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
};

/** Every derived fact of `actual` equals that of a buffer made whole from the same bytes. */
function assertSameAsWhole(actual: Buffer, what: string): void {
  const whole = createBuffer(actual.path, actual.bytes);
  assert.equal(actual.text, whole.text, `${what}: text`);
  assert.equal(actual.eol, whole.eol, `${what}: eol`);
  assert.equal(actual.bom, whole.bom, `${what}: bom`);
  assert.equal(actual.offsets.byteLength, whole.offsets.byteLength, `${what}: byteLength`);
  for (let u = 0; u <= whole.text.length; u++) {
    if (actual.offsets.at(u) !== whole.offsets.at(u)) {
      assert.fail(`${what}: unit ${u} is at byte ${actual.offsets.at(u)}, the whole decode says ${whole.offsets.at(u)}`);
    }
  }
  for (let b = 0; b <= whole.bytes.length; b++) {
    if (byteToUtf16(actual, b) !== byteToUtf16(whole, b)) assert.fail(`${what}: byte ${b} maps to a different unit`);
  }
}

test('a splice beside a byte that is not UTF-8 decodes as the whole file would', () => {
  // A Latin-1 é (E9) in UTF-8 text: the stray byte stays one U+FFFD of one byte, before and after the edit.
  const buffer = createBuffer('/latin.md', join('caf', [0xe9], ' au lait\n'));
  for (let at = 0; at <= buffer.bytes.length; at++) {
    for (const insert of ['x', '€', '😀', '\r\n', '']) {
      const end = Math.min(buffer.bytes.length, at + (insert === '' ? 1 : 0));
      assertSameAsWhole(splice(buffer, { file: buffer.path, start: at, end }, insert), `insert ${JSON.stringify(insert)} at ${at}`);
    }
  }
});

test('new bytes complete or break a character the old bytes left open', () => {
  // A lone lead byte (C3) is one U+FFFD; the continuation A9 written after it makes the two one é.
  const open = createBuffer('/open.txt', join('a', [0xc3], 'b'));
  const joined = splice(open, { file: open.path, start: 1, end: 2 }, Uint8Array.from([0xc3, 0xa9]));
  assert.equal(joined.text, 'aéb');
  assertSameAsWhole(joined, 'lead and continuation');
  const tail = splice(createBuffer('/tail.txt', join('a', [0xc3])), { file: '/tail.txt', start: 2, end: 2 }, Uint8Array.from([0xa9]));
  assert.equal(tail.text, 'aé');
  assertSameAsWhole(tail, 'continuation appended');
  // A three-byte sequence cut short (E2 82) is one U+FFFD; deleting the byte after it changes what follows it.
  const cut = createBuffer('/cut.txt', join('x', [0xe2, 0x82], 'yz'));
  assertSameAsWhole(splice(cut, { file: cut.path, start: 3, end: 4 }, Uint8Array.from([0xac])), 'sequence completed');
  assertSameAsWhole(splice(cut, { file: cut.path, start: 2, end: 3 }, ''), 'sequence shortened');
  // A run of stray continuation bytes longer than any character.
  const run = createBuffer('/run.txt', join('a', [0x80, 0x80, 0x80, 0x80, 0x80, 0x80], 'b'));
  for (let at = 0; at <= run.bytes.length; at++) assertSameAsWhole(splice(run, { file: run.path, start: at, end: at }, Uint8Array.from([0xf0, 0x9f])), `run at ${at}`);
});

test('a splice that joins or parts a CR and an LF counts one ending, and the file keeps its own', () => {
  const crlf = createBuffer('/crlf.md', enc('one\r\ntwo\r\nthree\r\n'));
  assert.equal(crlf.eol, 'crlf');
  // Deleting the CR leaves a bare LF: the file is mixed.
  const bare = splice(crlf, { file: crlf.path, start: 3, end: 4 }, '');
  assert.equal(bare.eol, 'mixed');
  assertSameAsWhole(bare, 'CR deleted');
  // Putting it back makes the pair again.
  const again = splice(bare, { file: bare.path, start: 3, end: 3 }, '\r');
  assert.equal(again.eol, 'crlf');
  assertSameAsWhole(again, 'CR restored');
  // A CR inserted before an LF, and an LF inserted after a CR, each make one CRLF.
  const lf = createBuffer('/lf.md', enc('a\nb\n'));
  assert.equal(splice(lf, { file: lf.path, start: 1, end: 1 }, '\r').eol, 'mixed');
  const cr = createBuffer('/cr.md', enc('a\rb\r'));
  assert.equal(cr.eol, 'cr');
  const joined = splice(splice(cr, { file: cr.path, start: 2, end: 2 }, '\n'), { file: cr.path, start: 5, end: 5 }, '\n');
  assert.equal(joined.eol, 'crlf');
  assertSameAsWhole(joined, 'LF after each CR');
  // Text between a CR and its LF parts them; taking it out joins them.
  const parted = splice(crlf, { file: crlf.path, start: 4, end: 4 }, 'x');
  assert.equal(parted.eol, 'mixed');
  assert.equal(splice(parted, { file: crlf.path, start: 4, end: 5 }, '').eol, 'crlf');
});

test('a byte-order mark is kept as written, typed before, or deleted, as the whole decode reads it', () => {
  const bom = createBuffer('/bom.md', join([0xef, 0xbb, 0xbf], '# Title\r\n\r\nText.\r\n'));
  assert.equal(bom.text[0], '﻿');
  const edited = splice(bom, { file: bom.path, start: 5, end: 10 }, 'Heading');
  assert.equal(edited.bom, true);
  assert.equal(edited.text[0], '﻿');
  assertSameAsWhole(edited, 'after the mark');
  const gone = splice(bom, { file: bom.path, start: 0, end: 3 }, '');
  assert.equal(gone.bom, false);
  assertSameAsWhole(gone, 'mark deleted');
  const before = splice(bom, { file: bom.path, start: 0, end: 0 }, 'x');
  assert.equal(before.bom, false);
  assertSameAsWhole(before, 'text before the mark');
  assertSameAsWhole(splice(gone, { file: bom.path, start: 0, end: 0 }, '﻿'), 'mark typed back');
  // Folding Source text back keeps the mark and the CRLF endings.
  const folded = fromText(bom.path, sourceTextOf(edited).text.slice(1).replace('Text.', 'More text.'), edited);
  assert.equal(folded.bom, true);
  assert.equal(folded.eol, 'crlf');
  assertSameAsWhole(folded, 'folded');
});

test('long runs of random splices over stray bytes, CRLF, CR, a mark and astral characters stay equal to a whole decode', () => {
  let seed = 20261209;
  const random = (n: number): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
  const pieces: (string | number[])[] = ['a', 'b ', 'é', '€', '😀', '\r\n', '\n', '\r', [0xe9], [0x80], [0xff], [0xc3], [0xe2, 0x82], [0xf0, 0x9f], [0xa9]];
  const some = (count: number): Uint8Array => join(...Array.from({ length: count }, () => pieces[random(pieces.length)]!));
  for (let round = 0; round < 6; round++) {
    let buffer = createBuffer('/fuzz.md', join(round % 2 ? [0xef, 0xbb, 0xbf] : [], some(40)));
    // More splices than the table keeps pieces for, so the whole decode that starts it over is crossed too.
    for (let step = 0; step < 300; step++) {
      const start = random(buffer.bytes.length + 1);
      const end = Math.min(buffer.bytes.length, start + random(6));
      let next: Buffer;
      try {
        next = splice(buffer, { file: buffer.path, start, end }, step % 3 === 0 ? pieces.map(String)[random(6)]! : some(random(4)));
      } catch (error) {
        // A range that cuts a character is refused; pick another.
        assert.ok(error instanceof RangeError);
        continue;
      }
      if (step % 10 === 0 || step > 290) assertSameAsWhole(next, `round ${round} step ${step}`);
      else assert.equal(next.text, createBuffer(next.path, next.bytes).text, `round ${round} step ${step}: text`);
      buffer = next;
    }
    assertSameAsWhole(buffer, `round ${round} end`);
  }
});

test('more edits than the table keeps pieces for start it over from one whole decode, and every edit still agrees', () => {
  let buffer = createBuffer('/many.txt', join('line one\r\n', [0xe9], ' line two\n'.repeat(50)));
  for (let step = 0; step < 400; step++) {
    const start = (step * 37) % (buffer.bytes.length + 1);
    buffer = splice(buffer, { file: buffer.path, start, end: Math.min(buffer.bytes.length, start + (step % 3)) }, step % 2 ? 'ab' : '\n');
    if (step % 25 === 0 || step > 395) assertSameAsWhole(buffer, `edit ${step}`);
  }
});
