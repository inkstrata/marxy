import { firstNotUtf8, sniff } from '../../../../../packages/core/src/encoding/decode.ts';
const b = (...p) => Uint8Array.from(Buffer.concat(p.map((x) => (Buffer.isBuffer(x) ? x : Buffer.from(x, 'utf8')))));
const bad = Buffer.from([0xe9]);
for (const [n, u] of [
  ['LF, bad byte on line 3, col 1', b('a\nb\n', bad, 'x')],
  ['CRLF line 3', b('a\r\nb\r\n', bad, 'x')],
  ['CR-only line 3', b('a\rb\r', bad, 'x')],
  ['astral+accents before on line 1: chars=4, bytes=9', b('é😀é', bad)],
  ['BOM + bad on line 1 after "ab"', b('\ufeffab', bad)],
]) { const d = firstNotUtf8(u); console.log(n, '=>', JSON.stringify(d)); }
