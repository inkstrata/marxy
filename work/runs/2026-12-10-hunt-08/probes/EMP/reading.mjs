import { readingOf, setsPlainReading } from '../../../../../packages/core/src/reading/index.ts';
const exts = ['json','jsonl','ndjson','csv','tsv','yaml','yml','toml','xml','ipynb','log','txt','md','svg','html','ini','env','plist'];
const V = { zero:[], bom:[0xEF,0xBB,0xBF], lf:[10], cr:[13], crlf:[13,10], one:[97], brace:[123], bracket:[91], quote:[34], comma:[44], lt:[60], dash:[45,45,45], bom16:[0xFF,0xFE], nl2:[10,10], sp:[32] };
for (const e of exts) for (const [n,b] of Object.entries(V)) {
  try { const r = readingOf(`/x/f.${e}`, Uint8Array.from(b)); 
    if (r && /undefined|NaN|\[object|-1/.test(r.html)) console.log('SUSPECT', e, n, r.id, r.html.match(/.{0,40}(undefined|NaN|\[object|-1).{0,40}/)?.[0]);
    setsPlainReading(`/x/f.${e}`, Uint8Array.from(b));
  } catch (x) { console.log('THROW', e, n, String(x).slice(0,120)); }
}
console.log('done');
