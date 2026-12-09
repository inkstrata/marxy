import { createBuffer, foldText, sourceTextOf, splice } from '../../../../../packages/core/src/index.ts';
const enc = new TextEncoder();
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = (a) => a[Math.floor(rnd()*a.length)];
const atoms = ['a','b','é','\r\n','\n','\r',' ','x\r\n'];
const lineBreakOf = (b) => b.eol==='crlf'?'\r\n':b.eol==='cr'?'\r':'\n';
let bad = 0;
for (let i=0;i<30000 && bad<8;i++){
  let s = rnd()<0.4?'﻿':''; const n=Math.floor(rnd()*9); for(let j=0;j<n;j++) s+=pick(atoms);
  const buf = createBuffer('x.txt', enc.encode(s));
  const { text } = sourceTextOf(buf);
  let cm = buf.bom ? text.slice(1) : text;
  // edit
  let a = Math.floor(rnd()*(cm.length+1)), b = Math.min(cm.length, a+Math.floor(rnd()*4));
  const split=(p)=>p>0&&p<cm.length&&cm.charCodeAt(p-1)===13&&cm.charCodeAt(p)===10; if(split(a)||split(b)) continue;
  const lb = lineBreakOf(buf);
  let ins=''; const m=Math.floor(rnd()*3); for(let j=0;j<m;j++) ins+=pick(atoms.map(x=>x.replace(/\r\n|\n/g, lb==='\r\n'?'\r\n':'\n')));
  if (lb==='\r\n') ins = ins.replace(/(?<!\r)\n/g,'\r\n'); // editor never holds a bare LF in crlf file
  if (lb==='\r') ins = ins.replace(/\r\n|\n/g,'\r');
  const next = cm.slice(0,a)+ins+cm.slice(b);
  const f = foldText(buf, next);
  const expected = (buf.bom?'﻿':'')+next;
  let got;
  if (f===null) got = s; else { const out = splice(buf, f.range, f.replacement); got = new TextDecoder('utf-8',{ignoreBOM:true}).decode(out.bytes); }
  if (got !== expected) { bad++; console.log('MISMATCH', buf.eol, JSON.stringify({file:s, next, got, expected})); }
}
console.log('bad', bad);
