import { TRANSFORMS } from '../../../../../packages/core/src/transforms/registry.ts';
const src = (await import('node:fs')).readFileSync('work/runs/2026-12-11-hunt-09/probes/TRF/fuzz.mjs','utf8');
const pieces = eval(src.match(/const pieces = (\[[\s\S]*?\n\]);/)[1]);
let seed = 777; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const bad = new Map();
for (let n = 0; n < 800; n++) {
  const k = 2 + Math.floor(rnd() * 5); let s = '';
  for (let i = 0; i < k; i++) s += pieces[Math.floor(rnd() * pieces.length)];
  for (const t of TRANSFORMS) {
    if (t.kind === 'literal') continue;
    const lf = t.fn(s);
    for (const [name, conv] of [['crlf', (x) => x.replace(/\n/g, '\r\n')], ['cr', (x) => x.replace(/\n/g, '\r')]]) {
      const o = t.fn(conv(s)); const back = o.replace(/\r\n|\r/g, '\n');
      if (back !== lf && !bad.has(t.id + name)) bad.set(t.id + name, [s, lf, o]);
    }
    const ob = t.fn('﻿' + s); const exp = (t.kind === 'edit' && lf !== s ? '﻿' : '') + lf;
    const exp2 = t.kind === 'edit' ? '﻿' + lf : lf;
    if (ob !== exp2 && !bad.has(t.id + 'bom')) bad.set(t.id + 'bom', [s, exp2, ob]);
  }
}
for (const [k, v] of bad) console.log(k, '\n IN ', JSON.stringify(v[0]).slice(0,260), '\n EXP', JSON.stringify(v[1]).slice(0,260), '\n GOT', JSON.stringify(v[2]).slice(0,260));
console.log('done', bad.size);
