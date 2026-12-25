// What the editor's record says was typed is what leaving Source would write: the places put over the buffer give the
// bytes the fold gives, whatever the file's line endings, its byte-order mark or its stray bytes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ChangeSet, EditorState } from '@codemirror/state';
import { createBuffer, utf16ToByte } from '@marxy/core';
import { NOTHING, over, thenAll } from '../drafts/patch.ts';
import { cmDocText, leaveSourceMode, lineSeparatorFor } from './buffer-commit.ts';
import { cmPosToUtf16 } from './cm-position.ts';
import { placeIn, posIn, splicesIn } from './typed.ts';

function rng(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return n === 0 ? 0 : ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

const enc = new TextEncoder();
const WORDS = ['a', 'bc', 'é', '日本', '\u{1f600}', ' ', '# ', '`'];
const ENDINGS: readonly (readonly string[])[] = [['\n'], ['\r\n'], ['\r'], ['\n', '\r\n'], ['\n', '\r\n', '\r']];

function fileOf(r: (n: number) => number): Uint8Array {
  const ends = ENDINGS[r(ENDINGS.length)]!;
  const strays = r(3) === 0;
  const out: number[] = r(4) === 0 ? [0xef, 0xbb, 0xbf] : [];
  for (let line = r(12); line >= 0; line--) {
    for (let w = r(4); w > 0; w--) out.push(...(strays && r(4) === 0 ? [[0xff], [0x80], [0xc3]][r(3)]! : enc.encode(WORDS[r(WORDS.length)]!)));
    out.push(...enc.encode(ends[r(ends.length)]!));
  }
  return Uint8Array.from(out);
}

const startOf = (bytes: Uint8Array) => {
  const buffer = createBuffer('/x.md', bytes);
  const separator = lineSeparatorFor(buffer);
  return { buffer, state: EditorState.create({ doc: cmDocText(buffer), extensions: [EditorState.lineSeparator.of(separator)] }) };
};

test('random typing: the places over the buffer are what a fold writes, at every key', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const r = rng(seed * 104729);
    const { buffer, state: first } = startOf(fileOf(r));
    let state = first;
    let changes = ChangeSet.empty(first.doc.length);
    for (let key = 0; key < 12; key++) {
      const specs: { from: number; to: number; insert: string }[] = [];
      // One place as a rule; several at once, as a second caret or Replace all makes them.
      // A caret never stands inside a character.
      const whole = (pos: number): number => (/[\udc00-\udc7f\udd00-\udfff]/.test(state.sliceDoc(pos, pos + 1)) && /[\ud800-\udbff]/.test(state.sliceDoc(pos - 1, pos)) ? pos + 1 : pos);
      let at = whole(r(state.doc.length + 1));
      for (let n = r(4) === 0 ? 3 : 1; n > 0 && at <= state.doc.length; n--) {
        const to = whole(Math.min(state.doc.length, at + r(5)));
        specs.push({ from: at, to, insert: r(3) === 0 ? '' : r(4) === 0 ? state.lineBreak : WORDS[r(WORDS.length)]! });
        at = whole(to + 1 + r(5));
      }
      const tr = state.update({ changes: specs });
      changes = changes.compose(tr.changes);
      state = tr.state;
      const typed = over(thenAll(NOTHING, buffer.bytes, splicesIn({ over: buffer, doc: first.doc, changes })), buffer.bytes);
      const fold = leaveSourceMode(buffer, state.sliceDoc(0, state.doc.length)).buffer.bytes;
      assert.deepEqual(typed, fold, `seed ${seed}, key ${key}, ${buffer.eol}`);
      // Every place of the text, in the bytes a fold writes, and back from the bytes it was typed over.
      const now = createBuffer('/x.md', typed);
      // Two stray bytes typed together can read as one character: the text is then not the one the bytes give.
      if (cmDocText(now) !== state.sliceDoc(0, state.doc.length) || lineSeparatorFor(now) !== state.lineBreak) continue;
      const typing = { over: buffer, doc: first.doc, changes };
      for (let pos = 0; pos <= state.doc.length; pos++) {
        if (whole(pos) !== pos || /[\udc00-\udfff]/.test(state.sliceDoc(pos, pos + 1))) continue;
        const place = placeIn(typing, pos);
        assert.equal(place.typed, utf16ToByte(now, cmPosToUtf16(now, state, pos)), `seed ${seed}, key ${key}, position ${pos}, ${buffer.eol}`);
        // A place no typing touched is the same one either way.
        if (changes.mapPos(changes.invertedDesc.mapPos(pos, -1), 1) === pos && changes.touchesRange(changes.invertedDesc.mapPos(pos, -1)) === false) {
          assert.equal(place.over, utf16ToByte(buffer, cmPosToUtf16(buffer, first, changes.invertedDesc.mapPos(pos, -1))));
          assert.equal(posIn(typing, place.over), pos);
        }
      }
    }
  }
});

test('a CRLF file gains no lone LF, and two words far apart are two places', () => {
  const { buffer, state } = startOf(enc.encode('\ufeffone\r\ntwo\r\nthree\r\n'));
  const tr = state.update({ changes: [{ from: 0, insert: 'x\r\ny' }, { from: 8, to: 13, insert: '3' }] });
  const splices = splicesIn({ over: buffer, doc: state.doc, changes: tr.changes });
  assert.deepEqual(splices.map((s) => [s.start, s.end, Buffer.from(s.text).toString()]), [[3, 3, 'x\r\ny'], [13, 18, '3']]);
});

test('a place in typed text is where that text goes in, and the way back is past it', () => {
  const { buffer, state } = startOf(enc.encode('one\ntwo\n'));
  const changes = state.update({ changes: { from: 4, insert: 'typed é\n' } }).changes;
  const typing = { over: buffer, doc: state.doc, changes };
  assert.deepEqual(placeIn(typing, 2), { over: 2, typed: 2 });
  assert.deepEqual(placeIn(typing, 11), { over: 4, typed: 12 });
  assert.deepEqual(placeIn(typing, 12), { over: 4, typed: 13 });
  assert.equal(posIn(typing, 4), 12);
  assert.equal(posIn(typing, 3), 3);
});
