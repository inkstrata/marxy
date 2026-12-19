import { createBuffer, splice, foldText, sourceTextOf } from '../../../../../packages/core/src/buffer/index.ts';
const pool = [0x41, 0x0d, 0x0a, 0x80, 0xbf, 0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80, 0xef, 0xbb, 0xff, 0x20];
let seed = 12345; const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
const mk = (n) => Uint8Array.from({ length: n }, () => pool[rnd(pool.length)]);
let bad = 0;
for (let i = 0; i < 30000 && bad < 6; i++) {
  const bytes = mk(1 + rnd(14));
  const b = createBuffer('x', bytes);
  const s = rnd(bytes.length + 1), e = s + rnd(bytes.length - s + 1);
  const ins = rnd(2) ? mk(rnd(4)) : new TextEncoder().encode(['', 'a', '\r', '\n', 'é', '\r\n'][rnd(6)]);
  let nb;
  try { nb = splice(b, { file: 'x', start: s, end: e }, ins, { anyByte: true }); } catch (err) { console.log('throw', [...bytes], s, e, [...ins], String(err)); bad++; continue; }
  const fresh = createBuffer('x', nb.bytes);
  const same = nb.text === fresh.text && nb.eol === fresh.eol && nb.bom === fresh.bom && JSON.stringify([...Array(nb.text.length + 1).keys()].map((u) => nb.offsets.at(u))) === JSON.stringify([...Array(fresh.text.length + 1).keys()].map((u) => fresh.offsets.at(u)));
  if (!same) { bad++; console.log('DIFF', [...bytes], s, e, [...ins], JSON.stringify(nb.text), JSON.stringify(fresh.text), nb.eol, fresh.eol, nb.bom, fresh.bom); }
}
console.log('done', bad);
