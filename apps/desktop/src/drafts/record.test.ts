import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeDraft, digestOf, encodeDraft, keptPlaces, LEAD_BYTES, sha256, WAS_BYTES, type Draft } from './record.ts';
import { NOTHING, thenOne } from './patch.ts';

const enc = new TextEncoder();
const dec = new TextDecoder();

async function sample(): Promise<Draft> {
  const disk = enc.encode('# Plan\r\n\r\nBuy bread and milk.\r\n');
  let patch = thenOne(NOTHING, disk, { start: 14, end: 19, text: enc.encode('br\u00f6d\n"x"') });
  patch = thenOne(patch, disk, { start: 2, end: 2, text: new Uint8Array([0xff, 0x0a]) });
  return {
    path: '/Users/ada/pl"an\\\u00e9.md',
    time: '2026-12-24T14:32:07.000Z',
    run: '9f3c',
    over: await digestOf(disk),
    places: keptPlaces(patch, disk),
    saving: { size: 3, sha256: await sha256(enc.encode('abc')) },
  };
}

test('a draft read back is the draft that was written, and its first line can be read by a person', async () => {
  const draft = await sample();
  const bytes = await encodeDraft(draft);
  assert.deepEqual(await decodeDraft(bytes), { result: 'ok', draft });
  const first = JSON.parse(dec.decode(bytes).split('\n')[0]!) as Record<string, unknown>;
  assert.equal(first.path, draft.path);
  assert.deepEqual(Object.keys(first), ['marxy', 'version', 'path', 'time', 'run', 'over', 'places', 'saving', 'sum']);
  const plain: Draft = { ...draft, saving: null, places: [] };
  assert.deepEqual(await decodeDraft(await encodeDraft(plain)), { result: 'ok', draft: plain });
});

test('each byte changed, and each length it can be cut to, is a damaged draft and never another one', async () => {
  const bytes = await encodeDraft(await sample());
  for (let i = 0; i < bytes.length; i++) {
    for (const by of [1, 0x20, 0x80]) {
      const bad = bytes.slice();
      bad[i] = bad[i]! ^ by;
      assert.equal((await decodeDraft(bad)).result, 'damaged', `byte ${i} ^ ${by}`);
    }
    assert.equal((await decodeDraft(bytes.subarray(0, i))).result, 'damaged', `cut to ${i}`);
  }
  assert.equal((await decodeDraft(new Uint8Array([...bytes, 0x20]))).result, 'damaged');
});

test('a damaged draft still says which file it was, when that can be read', async () => {
  const bytes = await encodeDraft(await sample());
  const cut = await decodeDraft(bytes.subarray(0, bytes.length - 1));
  assert.deepEqual(cut, { result: 'damaged', why: 'its sum is another', path: '/Users/ada/pl"an\\\u00e9.md' });
  const short = await decodeDraft(bytes.subarray(0, 20));
  assert.equal(short.result === 'damaged' && short.path, null);
});

test('a draft of a newer Marxy is told from a damaged one', async () => {
  const line = JSON.stringify({ marxy: 'draft', version: 2, path: '/Users/ada/a.md', other: [] }).slice(0, -1);
  const body = 'whatever it holds';
  const sum = await sha256(enc.encode(line + body));
  assert.deepEqual(await decodeDraft(enc.encode(`${line},"sum":"${sum}"}\n${body}`)), { result: 'newer', path: '/Users/ada/a.md' });
  assert.equal((await decodeDraft(enc.encode(`${line},"sum":"${sum}"}\n${body}.`))).result, 'damaged');
});

test('what stood before a place and what it replaced are bounded, and cut between characters', () => {
  const disk = enc.encode('\u65e5'.repeat(4000));
  const [place] = keptPlaces([{ from: 3000, to: 12000, text: new Uint8Array(0) }], disk);
  assert.ok(place!.lead.length <= LEAD_BYTES && place!.was.length <= WAS_BYTES);
  assert.ok(!dec.decode(place!.lead).includes('\ufffd') && !dec.decode(place!.was).includes('\ufffd'));
  // The file as it was, also where another place stood just before: what stood before a place is never nothing for that.
  const two = keptPlaces([{ from: 0, to: 3, text: new Uint8Array(1) }, { from: 9, to: 9, text: new Uint8Array(1) }], disk);
  assert.equal(two[1]!.lead.length, 9);
});
