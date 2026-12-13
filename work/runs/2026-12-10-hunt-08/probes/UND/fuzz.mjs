import { createBuffer, splice, byteToUtf16 } from '../../../../../packages/core/src/buffer/buffer.ts';
let seed = Number(process.argv[2] ?? 1);
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const enc = new TextEncoder();
const frags = ['a', 'é', '😀', '\n', '\r\n', '\r', '日本', '\u00ef\u00bb\u00bf', ''];
const rawFrags = [[0xe2], [0x82], [0xff], [0xf0, 0x9f], [0x98, 0x80], [0xc3], [0xa9], [0x0d], [0x0a], [0xef,0xbb,0xbf]];
function mk(kind) {
  const parts = [];
  for (let i = 0; i < 400; i++) parts.push(enc.encode(pick(frags) + 'line ' + i + '\n'.repeat(kind === 'lf' ? 1 : 0) + (kind === 'crlf' ? '\r\n' : '')));
  if (kind === 'stray') parts.splice(50, 0, new Uint8Array([0xe9]));
  const n = parts.reduce((s, p) => s + p.length, 0); const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
function cmp(a, b, tag) {
  const bad = [];
  if (a.text !== b.text) bad.push('text');
  if (a.eol !== b.eol) bad.push(`eol ${a.eol}/${b.eol}`);
  if (a.bom !== b.bom) bad.push('bom');
  if (a.offsets.byteLength !== b.offsets.byteLength) bad.push(`byteLength ${a.offsets.byteLength}/${b.offsets.byteLength}`);
  if (a.text === b.text) for (let i = 0; i <= a.text.length; i++) if (a.offsets.at(i) !== b.offsets.at(i)) { bad.push(`at(${i}) ${a.offsets.at(i)}/${b.offsets.at(i)}`); break; }
  if (a.text === b.text && a.offsets.byteLength === b.offsets.byteLength) for (let i = 0; i <= a.bytes.length; i += 1) if (byteToUtf16(a, i) !== byteToUtf16(b, i)) { bad.push(`byteToUtf16(${i})`); break; }
  return bad.length ? tag + ': ' + bad.join(', ') : null;
}
// valid boundary pick: need a legal splice range; try random, catch RangeError
const kinds = ['lf', 'crlf', 'stray', 'lf'];
let fails = 0;
for (const kind of kinds) {
  for (let run = 0; run < 3; run++) {
    let b = createBuffer('x', mk(kind));
    const hist = [];
    for (let step = 0; step < 700 && fails < 6; step++) {
      const len = b.bytes.length;
      const s = Math.floor(rnd() * (len + 1)); const e = Math.min(len, s + Math.floor(rnd() * 6));
      const rep = rnd() < 0.5 ? enc.encode(pick(frags)) : Uint8Array.from(pick(rawFrags));
      let nb; try { nb = splice(b, { file: 'x', start: s, end: e }, rep); } catch { continue; }
      hist.push({ s, e, before: b.bytes.slice(s, e), rep });
      b = nb;
      const m = cmp(b, createBuffer('x', b.bytes), `${kind} run${run} step${step}`);
      if (m) { console.log(m, JSON.stringify({ s, e, rep: [...rep] })); fails++; break; }
    }
    // undo all
    for (let i = hist.length - 1; i >= 0 && fails < 6; i--) {
      const h = hist[i];
      try { b = splice(b, { file: "x", start: h.s, end: h.s + h.rep.length }, h.before); } catch (err) { console.log(kind, "UNDO THROWS at", i, String(err.message), JSON.stringify({s:h.s,rep:[...h.rep]})); fails++; break; }
      if (i % 50 === 0 || i === 0) { const m = cmp(b, createBuffer('x', b.bytes), `${kind} run${run} undo${i}`); if (m) { console.log(m); fails++; break; } }
    }
  }
}
console.log('done fails', fails);
