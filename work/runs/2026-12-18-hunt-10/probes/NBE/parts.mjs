import { parseMarkdown } from '../../../../../packages/core/src/index.ts';
import { movePart, removePart } from '../../../../../apps/desktop/src/changes/part-edits.ts';
const enc = (s) => new TextEncoder().encode(s), dec = (b) => new TextDecoder().decode(b);
const apply = (bytes, s) => { const o = new Uint8Array(bytes.length - (s.range.end - s.range.start) + s.replacement.length); o.set(bytes.subarray(0, s.range.start)); o.set(s.replacement, s.range.start); o.set(bytes.subarray(s.range.end), s.range.start + s.replacement.length); return o; };
const show = (s) => JSON.stringify(s);
const bodies = [
 '# A\r\rpara one\rline two\r\r# B\r\rtwo\r',
 '# A\r\n\r\npara\n\n# B\r\n\r\ntwo',
 'para one\r> quote\r> more\r\rpara two\r',
 '- a\r- b\r- c\r',
 '- a\r\n- b\n- c\r\n',
 '1. a\r2. b\r3. c\r',
 '```\rcode\r```\r\rafter\r',
 '| a | b |\r| - | - |\r| 1 | 2 |\r\rtext\r',
 'one\r\r\r\rtwo\r\r\r\rthree',
];
for (const t of bodies) {
  const b = enc(t); const doc = parseMarkdown(b, { file: 't.md' });
  const kids = doc.children.filter((c) => c.src);
  for (let k = 0; k < kids.length; k++) for (const dir of [-1, 1]) {
    let r; try { r = movePart(doc, b, kids[k], kids[k], dir); } catch (e) { console.log('THROW', show(t), k, dir, String(e)); continue; }
    if (!r || r.refused) continue;
    const n = apply(b, r); const d2 = parseMarkdown(n, { file: 't.md' });
    // endings multiset must be preserved
    const cnt = (s) => [(s.match(/\r\n/g)||[]).length, (s.replace(/\r\n/g,'').match(/\r/g)||[]).length, (s.replace(/\r\n/g,'').match(/\n/g)||[]).length];
    const a = cnt(t), c = cnt(dec(n));
    if (a.join() !== c.join() || n.length !== b.length) console.log('ENDINGS', show(t), k, dir, show(dec(n)), a, c);
    // inverse
    const back = d2.children.filter((x) => x.src);
    const idx = dir === -1 ? k - 1 : k + 1;
    const inv = back[idx] && movePart(d2, n, back[idx], back[idx], -dir);
    if (inv && !inv.refused) { const bb = apply(n, inv); if (dec(bb) !== t) console.log('INVERSE', show(t), k, dir, show(dec(bb))); }
  }
  for (let k = 0; k < kids.length; k++) { const r = removePart(doc, b, kids[k], kids[k]); if (r && !r.refused) { const n = dec(apply(b, r)); const d = parseMarkdown(enc(n), { file: 't.md' }); if (n.includes('\r\r\r') || /^\s*$/.test(n) === false && false) console.log('RM', show(t), k, show(n)); } }
}
console.log('done');
