import { txItem, groupsFor } from '../../../../../apps/desktop/src/left/transforms-model.ts';
import { changesOf } from '../../../../../apps/desktop/src/changes/patch.ts';
const enc = new TextEncoder();
const base = ['---','title: "T"','---','','# Head','','Para  one   ','continues here   ','','```js','a   ','b','```','','- [ ] t1','- [x] t2','','1. a','1. b','7. c','','| a | bbb |','|---|---|','| 1 | 2 |','','$$','x   +  y','$$','','## Sub','\tTabbed line','tail','tail','b','a',''].join('\n');
const ids = groupsFor('markdown').flatMap(g => g.items.map(i => i.id));
for (const [name, eol, bom] of [['lf','\n',''],['crlf','\r\n',''],['cr','\r',''],['bomcrlf','\r\n','﻿']]) {
  const t = bom + base.replace(/\n/g, eol);
  for (const id of ids) {
    const e = txItem(id).fx(t, null, null);
    if (e.text === t) { if (e.c !== 0) console.log(name, id, 'c != 0 for unchanged'); continue; }
    const c = changesOf('/x.md', enc.encode(t), enc.encode(e.text));
    const patch = c?.patch ?? '';
    const minus = patch.split(/\r\n|\r|\n/).filter(l => /^-[^-]|^-$/.test(l)).length;
    const plus = patch.split(/\r\n|\r|\n/).filter(l => /^\+[^+]|^\+$/.test(l)).length;
    const exp = minus || plus;
    if (exp !== e.c || plus - minus !== e.d) console.log(name, id, 'c', e.c, 'd', e.d, 'patch -', minus, '+', plus, c ? '' : 'no patch');
  }
}
console.log('done', ids.length);
