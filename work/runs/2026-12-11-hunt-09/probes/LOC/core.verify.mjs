import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
import { firstNotUtf8 } from '../../../../../packages/core/src/encoding/decode.ts';
const enc = (s) => new TextEncoder().encode(s);
const show = (p, t) => { const r = readingOf(p, enc(t)); return r?.failed ? 'FAILED line ' + r.failed.line + ' ' + r.failed.why : (r ? r.id : 'null'); };
for (const eol of ['\n', '\r\n', '\r']) {
  console.log(JSON.stringify(eol), 'toml', show('x.toml', ['k = 1', '[s]', 'v = "a"', 'w = 2', ''].join(eol)), '| yaml', show('x.yaml', ['k: 1', 'list:', '  - a', '  - b', ''].join(eol)), '| jsonl', show('x.jsonl', ['{"q":1}', '{"q":2}', '{"q":3}', ''].join(eol)));
  console.log(JSON.stringify(eol), 'toml broken line 4', show('y.toml', ['k = 1', '[s]', 'v = "a"', 'w = = 2', ''].join(eol)));
}
const u = (...a) => Uint8Array.from(a);
console.log('LOC-07 CR-only', JSON.stringify(firstNotUtf8(u(0x61, 13, 0x62, 13, 0xe9, 0x78))));
console.log('LOC-07 accents', JSON.stringify(firstNotUtf8(Uint8Array.from([...enc('éé€'), 0xe9]))));
