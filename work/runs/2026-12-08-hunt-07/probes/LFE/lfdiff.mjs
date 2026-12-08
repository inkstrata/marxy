import { parseMarkdown, lfParseOf } from '../../../../../packages/core/src/index.ts';
const enc = new TextEncoder(), dec = new TextDecoder('utf-8',{ignoreBOM:true});
const frags = ['# H\r\n','a  \r','b\n','- x\r\n','- y\r','\r\n','\r','\n','```js\r\nlet a;\r\n```\r\n','> q\r\n','| a | b |\r\n|---|---|\r\n| 1 | 2 |\r\n','[x]: http://e.com "t\r\nt"\r\n','---\r\ntitle: a\r\n---\r\n','é','text *em\r\nphrase* `c\r\nd`\r\n','1. a\r\n   b\r\n','<div>\r\nx\r\n</div>\r\n','$$\r\nx\r\n$$\r\n','[^1]: n\r\n    m\r\n','a\\r\nb\r\n'];
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const strip = (n) => JSON.stringify(n);
function norm(n){ return JSON.parse(JSON.stringify(n,(k,v)=>k==='file'?undefined:v)); }
let bad = 0;
for (let i = 0; i < 4000 && bad < 6; i++) {
  let s = rnd() < 0.5 ? '﻿' : '';
  const n = 1 + Math.floor(rnd()*7);
  for (let j=0;j<n;j++) s += frags[Math.floor(rnd()*frags.length)];
  const bytes = enc.encode(s);
  let a, b, pair;
  try {
    a = parseMarkdown(bytes, {path:'x.md'});
    pair = lfParseOf(bytes, a.ast ?? a);
  } catch(e){ console.log('ERR', e.message); break; }
  if (!pair) { nul=(globalThis.nul||0)+1; globalThis.nul=nul; continue; } globalThis.ok=(globalThis.ok||0)+1;
  const lfBytes = enc.encode(pair.text);
  const direct = parseMarkdown(lfBytes, {path:'x.md'});
  const d = norm(direct.ast ?? direct), p = norm(pair.doc);
  if (JSON.stringify(d) !== JSON.stringify(p)) { bad++; console.log('DIFF', JSON.stringify(s)); 
    const ds = JSON.stringify(d), ps = JSON.stringify(p); let k=0; while(ds[k]===ps[k])k++; console.log(' direct:', ds.slice(Math.max(0,k-80),k+80)); console.log(' lfcopy:', ps.slice(Math.max(0,k-80),k+80)); }
}
console.log("done bad=", bad, "ok", globalThis.ok, "null", globalThis.nul);
