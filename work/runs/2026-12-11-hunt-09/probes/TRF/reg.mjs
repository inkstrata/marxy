import { TRANSFORMS } from '../../../../../packages/core/src/transforms/registry.ts';
const base = [
  '---', 'title: "Hello   World"', 'tags: [a,  b]', '---', '',
  '# Heading  One', '',
  'Some   text with `inline  code` and $x  +  y$ and "quotes" -- dash...  Tail   ', '',
  '```js', 'const   a = "q";  // end   ', '- not a list', '# not heading', '```', '',
  '$$', 'a   +   b', '- x', '$$', '',
  '- item   one', '* item two', '+ item three', '',
  '> quote  line', '',
  '| a | b |', '|---|---|', '| 1 | 2 |', '',
  'Last  line   here  ', ''
].join('\n');
const variants = { lf: base, crlf: base.replace(/\n/g, '\r\n'), cr: base.replace(/\n/g, '\r'), bomcrlf: '﻿' + base.replace(/\n/g, '\r\n') };
const prot = (s) => { // protected spans on lf text
  const lf = s.replace(/^﻿/, '').replace(/\r\n|\r/g, '\n');
  const out = []; let m;
  const re = /^---\n[\s\S]*?\n---\n|^```[\s\S]*?\n```$|^\$\$\n[\s\S]*?\n\$\$$/gm;
  while ((m = re.exec(lf))) out.push(m[0]);
  return out;
};
for (const t of TRANSFORMS) {
  const res = {};
  for (const [k, v] of Object.entries(variants)) {
    let o; try { o = t.fn(v); } catch (e) { console.log(t.id, k, 'THROW', e.message); continue; }
    res[k] = o;
    const bomIn = v.startsWith('﻿'), bomOut = o.startsWith('﻿');
    if (t.kind === 'edit' && bomIn !== bomOut) console.log(t.id, k, 'BOM changed', bomIn, bomOut);
    if (t.kind !== 'edit' && bomOut) console.log(t.id, k, 'derive carries BOM');
    if (k === 'crlf' && t.kind !== 'literal' && /(?<!\r)\n/.test(o)) console.log(t.id, k, 'bare LF in CRLF output');
    if (k === 'cr' && t.kind !== 'literal' && /\n/.test(o)) console.log(t.id, k, 'LF in CR output');
    if (t.outsideCode) {
      const before = prot(v), after = prot(o);
      for (const p of before) if (!after.includes(p)) console.log(t.id, k, 'PROTECTED CHANGED', JSON.stringify(p).slice(0, 80));
    }
    if (t.idempotent) { const o2 = t.fn(o); if (o2 !== o && k==='lf') console.log(t.id, 'not idempotent'); }
  }
  // cross-variant: result of crlf, converted to lf, equals lf result (for edit)
  if (t.kind === 'edit' && res.lf && res.crlf) {
    const a = res.crlf.replace(/\r\n/g, '\n');
    if (a !== res.lf) console.log(t.id, 'CRLF result differs from LF result');
    const c = res.cr?.replace(/\r/g, '\n'); if (c !== res.lf) console.log(t.id, 'CR result differs from LF result');
  }
}
console.log('done', TRANSFORMS.length);
