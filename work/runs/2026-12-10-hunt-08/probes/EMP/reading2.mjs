import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
const V = { zero:[], lf:[10], crlf:[13,10], cr:[13], bom:[0xEF,0xBB,0xBF], one:[97] };
for (const e of ['csv','jsonl','json','yaml','txt','log','xml','toml']) for (const [n,b] of Object.entries(V)) {
  const r = readingOf(`/x/f.${e}`, Uint8Array.from(b));
  if (!r) { console.log(e,n,'null'); continue; }
  const {html, ...rest} = r; console.log(e,n,r.id, JSON.stringify(rest).slice(0,260), '| html:', html.replace(/<[^>]+>/g,'|').replace(/\|+/g,'|').slice(0,100));
}
