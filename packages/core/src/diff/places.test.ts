// The places a file changed at, judged by the bytes each names in the new file.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedPlaces, type ChangedPlaces } from './places.ts';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const at = (before: string, after: string): ChangedPlaces => changedPlaces(bytes(before), bytes(after))!;
/** Each place as its kind and the text it stands at; a removal as the text after it. */
const said = (before: string, after: string): string[] => {
  const b = bytes(after);
  const text = (from: number, to?: number): string => new TextDecoder().decode(b.subarray(from, to));
  return at(before, after).places.map((p) => (p.kind === 'removed' ? `removed ${p.removed} before ${JSON.stringify(text(p.start).slice(0, 8))}` : `${p.kind} ${text(p.start, p.end)}`));
};

const doc = '# Title\n\nOne is here.\n\nTwo is here.\n\nThree is here.\n';

test('the same bytes have no places and are not said to differ', () => {
  assert.deepEqual(at(doc, doc), { places: [], whole: false, spacing: false, exact: true, grew: false });
  assert.deepEqual(at('', ''), { places: [], whole: false, spacing: false, exact: true, grew: false });
});

test('a changed line, an added one and one taken out are each a place', () => {
  assert.deepEqual(said(doc, doc.replace('Two is', 'Two was')), ['changed wa']);
  assert.deepEqual(said(doc, doc.replace('Two is here.\n', 'Two is here.\n\nNew.\n')), ['added New.']);
  assert.deepEqual(said(doc, doc.replace('Two is here.\n\n', '')), ['removed 1 before "Three is"']);
  assert.deepEqual(said(doc, doc.replace('\nThree is here.\n', '')), ['removed 1 before ""']);
  assert.deepEqual(said('', 'New.\n'), ['added New.']);
  assert.deepEqual(said('Old.\n', ''), ['removed 1 before ""']);
});

test('two changes apart are two places, and two with only blank lines between are one', () => {
  assert.deepEqual(said(doc, doc.replace('One is here.', '1st!').replace('Three is here.', '3rd!')), ['changed 1st!', 'changed 3rd!']);
  assert.equal(at(doc, doc.replace('One is here', 'ONE').replace('Two is here', 'TWO')).places.length, 1);
});

test('a value changed in a file of one line is that value', () => {
  const json = '{"name":"plan","size":12,"tags":["a","b"]}';
  assert.deepEqual(said(json, json.replace('12', '4096')), ['changed 4096']);
  // The narrowing never cuts a character in two.
  assert.deepEqual(said('caf\u00e9 au lait\n', 'caf\u00e8 au lait\n'), ['changed \u00e8']);
});

test('words only taken out are a place in the line that lost them, never on its ending', () => {
  const at_ = (after: string): string[] => said(doc, after);
  assert.deepEqual(at_(doc.replace('One is here.', 'One is')), ['changed s'], 'cut from the end');
  assert.deepEqual(at_(doc.replace('One is here.', 'is here.')), ['changed i'], 'from the start');
  assert.deepEqual(at_(doc.replace('One is here.', 'One here.')), ['changed e'], 'from the middle: the character they followed');
  assert.deepEqual(said('Caf\u00e9 noir\n\nEnd\n', 'Caf\u00e9\n\nEnd\n'), ['changed \u00e9'], 'a whole character');
  assert.deepEqual(said('One two', 'One'), ['changed e'], 'with no ending');
});

test('line endings and blank lines alone are spacing, never a place', () => {
  for (const after of [doc.replace(/\n/g, '\r\n'), doc.replace(/\n/g, '\r'), doc.replace('\n\n', '\n\n\n'), doc.trimEnd()]) {
    assert.deepEqual({ ...at(doc, after), grew: false }, { places: [], whole: false, spacing: true, exact: true, grew: false }, JSON.stringify(after));
  }
  // A word changed in a file whose endings changed too is the one place.
  assert.deepEqual(said(doc, doc.replace('Two is', 'Two was').replace(/\n/g, '\r\n')).length, 1);
});

test('a file that kept nothing is replaced; one that grew says so', () => {
  const many = (word: string): string => Array.from({ length: 40 }, (_, i) => `${word} ${i}\n`).join('\n');
  assert.equal(at(many('old'), many('new')).whole, true);
  assert.equal(at(many('old'), many('old') + many('new')).whole, false, 'all of the old one is there');
  assert.equal(at(many('old'), many('old').replace('old 7\n', 'x\n')).whole, false);
  assert.equal(at('a\n', 'b\n').whole, false, 'too short to be called replaced');
  assert.equal(at('one\n', 'one\ntwo\n').grew, true);
  assert.equal(at('one', 'one, and more\n').grew, true);
  assert.equal(at('one\ntwo\n', 'one\n2\ntwo\n').grew, false);
  assert.equal(at('', 'one\n').grew, false);
});

test('bytes that are not UTF-8 are places at their own offsets', () => {
  const before = Uint8Array.from([0x61, 0x0a, 0xff, 0xfe, 0x0a, 0x62, 0x0a]);
  const after = Uint8Array.from([0x61, 0x0a, 0xff, 0xfd, 0x0a, 0x62, 0x0a]);
  const [place] = changedPlaces(before, after)!.places;
  assert.ok(place && place.start >= 2 && place.end <= 4 && place.end > place.start, JSON.stringify(place));
});

test('random edits: every line the new file has and the old one has not is inside a place', () => {
  let seed = 7;
  const next = (n: number): number => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let round = 0; round < 300; round++) {
    const lines = Array.from({ length: 1 + next(20) }, (_, i) => (next(4) === 0 ? '' : `line ${i}`));
    const edited = lines.flatMap((l, i) => (next(5) === 0 ? [] : next(5) === 0 ? [l, `new ${round} ${i}`] : [l]));
    const end = next(2) === 0 ? '\n' : '';
    const before = lines.join('\n') + end;
    const after = edited.join('\n') + end;
    const found = at(before, after);
    const had = new Set(lines);
    let offset = 0;
    for (const l of edited) {
      if (l !== '' && !had.has(l)) assert.ok(found.places.some((p) => p.start <= offset && p.end >= offset + l.length), `${JSON.stringify(before)} to ${JSON.stringify(after)}: ${l}`);
      offset += l.length + 1;
    }
    for (const p of found.places) assert.ok(p.start <= p.end && p.end <= after.length);
    assert.deepEqual([...found.places].sort((x, y) => x.start - y.start), found.places);
  }
});
