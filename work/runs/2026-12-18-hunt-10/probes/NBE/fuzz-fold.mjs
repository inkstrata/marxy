import { createBuffer, foldText, sourceTextOf, encodeSourceText, fromText } from '../../../../../packages/core/src/buffer/index.ts';
const pool = [0x41, 0x0d, 0x0a, 0x80, 0xbf, 0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80, 0xef, 0xbb, 0xff, 0x20];
let seed = 777; const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
const mk = (n) => Uint8Array.from({ length: n }, () => pool[rnd(pool.length)]);
const fromHex = (b) => [...b].map((x) => x.toString(16)).join(' ');
const ins = ['', 'a', '\r', '\n', 'é', '\r\n', '\u{1F600}', '\udc80', '\udcbf', 'x\ny'];
let bad = 0; const seen = {};
for (let i = 0; i < 40000 && bad < 8; i++) {
  const bytes = mk(1 + rnd(12));
  const b = createBuffer('x', bytes);
  const st = sourceTextOf(b);
  const skip = b.bom ? 1 : 0;
  const t = st.text.slice(skip);
  const s = rnd(t.length + 1), e = s + rnd(t.length - s + 1);
  const text = t.slice(0, s) + ins[rnd(ins.length)] + t.slice(e);
  const nb = fromText('x', text, b);
  const want = encodeSourceText((b.bom ? '\ufeff' : '') + text);
  // oracle only meaningful when eol none/lf, or the text has no bare \n introduced
  const key = b.eol; 
  if (nb.bytes.length === want.length && nb.bytes.every((v, k) => v === want[k])) continue;
  if (b.eol === 'crlf' || b.eol === 'mixed' ) continue; // eol conversion expected
  seen[key] = (seen[key] ?? 0) + 1;
  if (bad < 8) { bad++; console.log(b.eol, 'bytes', fromHex(bytes), 'text', JSON.stringify(text), 'got', fromHex(nb.bytes), 'want', fromHex(want)); }
}
console.log('done', bad, seen);
