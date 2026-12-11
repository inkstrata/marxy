// Punycode labels as a hostile link writes them: the RFC 3492 vectors still decode, and a label no resolver would take
// is shown as written, at once.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { cpuNow } from '../testing/cpu-clock.ts';
import { hostnameToUnicode, punycodeDecode } from './punycode.ts';

const LABEL_MAX = 63;

process.noDeprecation = true;
const { encode } = await import('node:punycode');

test('RFC 3492 sample strings decode as before', () => {
  const vectors: [string, string][] = [
    ['egbpdaj6bu4bxfgehfvwxn', 'ليهمابتكلموشعربي؟'],
    ['b1abfaaepdrnnbgefbadotcwatmq2g4l', 'почемужеонинеговорятпорусски'],
    ['PorqunopuedensimplementehablarenEspaol-fmd56a', 'PorquénopuedensimplementehablarenEspañol'],
    ['3B-ww4c5e180e575a65lsy2b', '3年B組金八先生'],
    ['bcher-kva', 'bücher'],
    ['pple-43d', 'аpple'],
  ];
  for (const [label, unicode] of vectors) assert.equal(punycodeDecode(label), unicode, label);
  assert.equal(hostnameToUnicode('www.xn--bcher-kva.example'), 'www.bücher.example');
});

test('a label past 63 octets is shown as written, without decoding it', () => {
  // Each code point lower than the last makes the decoder insert at the front: quadratic in the label's length.
  let text = '';
  for (let cp = 0x4e00 + 20_000; cp > 0x4e00; cp--) text += String.fromCodePoint(cp);
  const host = `xn--${encode(text)}.example`;
  let ms = Number.POSITIVE_INFINITY;
  let shown = '';
  for (let run = 0; run < 3; run++) {
    const t0 = cpuNow();
    shown = hostnameToUnicode(host);
    ms = Math.min(ms, cpuNow() - t0);
  }
  assert.equal(shown, host);
  // Decoding it would take seconds; the fastest of three runs keeps a pause on a busy runner from deciding this.
  assert.ok(ms < 250, `a hostile label took ${ms.toFixed(0)} ms`);
  const longest = `xn--${'a'.repeat(LABEL_MAX - 5)}-`;
  assert.equal(hostnameToUnicode(longest), 'a'.repeat(LABEL_MAX - 5));
  assert.equal(hostnameToUnicode(`${longest}a`), `${longest}a`);
});

test('a label whose deltas overflow is refused as damage, not decoded', () => {
  for (const label of ['99999999999a', 'a-99999999999b', '9'.repeat(40) + 'a']) {
    assert.throws(() => punycodeDecode(label), /^Error: bad punycode$/, label);
    assert.equal(hostnameToUnicode(`xn--${label}.example`), `xn--${label}.example`);
  }
  // Below '0' is no digit: `!` once read as 11, and `a-!a` decoded to "a\u0085".
  assert.throws(() => punycodeDecode('a-!a'), /^Error: bad punycode$/);
  assert.equal(hostnameToUnicode('xn--a-!a.example'), 'xn--a-!a.example');
});
