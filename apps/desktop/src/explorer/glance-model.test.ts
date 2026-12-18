// What the glance shows of the bytes read on rest: text as it is, marked when the file is longer than what was read, and the
// card for bytes that are not text.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardBytes, cardKind, GLANCE_MAX, glanceBody } from './glance-model.ts';

const enc = new TextEncoder();

test('text is shown as it is, with its line ends made one kind, and is whole when the file is no longer than the read', () => {
  const body = glanceBody('/a/b.md', enc.encode('# One\r\ntwo\rthree'), 15);
  assert.deepEqual(body, { kind: 'text', text: '# One\ntwo\nthree', cut: false });
});

test('a file longer than what was read is cut, and a cut inside a character leaves no stray mark', () => {
  const bytes = enc.encode('caf\u00e9').slice(0, 4);
  const body = glanceBody('/a/b.txt', bytes, 900);
  assert.equal(body.kind, 'text');
  assert.equal(body.kind === 'text' && body.cut, true);
  assert.equal(body.kind === 'text' && body.text, 'caf');
});

test('with no size known, a read that came back full is taken as cut', () => {
  assert.equal(glanceBody('/a/b.txt', new Uint8Array(GLANCE_MAX).fill(97), null).kind === 'text' && true, true);
  const full = glanceBody('/a/b.txt', new Uint8Array(GLANCE_MAX).fill(97), null);
  assert.equal(full.kind === 'text' && full.cut, true);
  const short = glanceBody('/a/b.txt', enc.encode('hi'), null);
  assert.equal(short.kind === 'text' && short.cut, false);
});

test('bytes that are not text are a card, with at most their first 4,096 bytes', () => {
  const body = glanceBody('/a/b.bin', new Uint8Array([0x89, 0x50, 0x00, 0x01, ...new Array(6000).fill(0)]), 6004);
  assert.equal(body.kind, 'card');
  assert.equal(body.kind === 'card' && body.head.length, 4096);
});

test('the card names the format its first bytes carry, else what the name reads as, and shows the bytes', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.match(cardKind('/a/x.dat', png), /PNG/);
  assert.match(cardBytes(png), /89 50 4E 47/);
  assert.ok(cardKind('/a/x.dat', new Uint8Array([1, 2, 3])).length > 0);
});
