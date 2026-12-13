import { COPY_TARGETS, copyAsFromText } from '../../../../../packages/core/src/operations/copy-as.ts';
for (const [name, text] of [['empty',''],['lf','\n'],['crlf','\r\n'],['cr','\r'],['one','a'],['bom','\uFEFF']]) for (const path of ['/x/a.md','/x/a.csv','/x/a.json','/x/a.ts']) {
  const input = copyAsFromText(text, { path });
  for (const t of COPY_TARGETS) {
    try { const r = t.build(input); const s = JSON.stringify(r.text); const h = r.html===undefined?'':JSON.stringify(r.html);
      if (/undefined|NaN|\[object/.test(s+h)) console.log('BAD', name, path, t.id, s.slice(0,80));
      else if (name==='empty' && path==='/x/a.md') console.log(t.id, s.slice(0,70), h.slice(0,50));
    } catch (e) { console.log('THROW', name, path, t.id, String(e).slice(0,100)); }
  }
}
