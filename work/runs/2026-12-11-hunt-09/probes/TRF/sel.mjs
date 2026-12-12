import { groupsFor, txItem } from '../../../../../apps/desktop/src/left/transforms-model.ts';
const base = [
  '---','title: "T"','---','',
  '# Heading  One','',
  'Some text   with `code`  and   $x  +  y$','continued line   ','',
  '```md','# in fence','- a','  b','```','',
  '- [ ] task one','- [x] task two','',
  '1. one','1. two','5. three','',
  '| a | bbb |','|---|---|','| 1 | 2 |','',
  '$$','# not heading','a   +   b','$$','',
  '## Sub','tail   ','',
].join('\n');
const ids = ['trim-trailing','tabs-to-spaces','unwrap','wrap-80','sort-lines','dedupe-lines','promote','demote','renumber-list','table-align','tick-all','untick-all','eol-lf','final-newline','invisible'];
const split = (t) => t.match(/[^\r\n]*(?:\r\n|\n|\r)|[^\r\n]+/g) || [];
for (const [name, eol, bom] of [['lf','\n',''],['crlf','\r\n',''],['cr','\r',''],['bomcrlf','\r\n','﻿']]) {
  const t = bom + base.replace(/\n/g, eol) ;
  const ps = split(t);
  for (let a = 0; a < ps.length; a++) for (const len of [1,2,3]) {
    const b = Math.min(ps.length, a + len);
    const pre = ps.slice(0,a).join(''), post = ps.slice(b).join('');
    for (const id of ids) {
      if (id==='eol-lf' && eol==='\n') continue;
      const e = txItem(id).fx(t, {a,b}, null);
      if (!e.text.startsWith(pre) || !e.text.endsWith(post) || e.text.length < pre.length+post.length) {
        console.log(name, id, `sel ${a}-${b}`, 'OUTSIDE CHANGED', JSON.stringify(e.text.slice(0,60)), 'pre', JSON.stringify(pre.slice(-30))); }
      // fence/math intact when selection covers them whole
    }
  }
  // whole-file protected check
  for (const id of ['unwrap','wrap-80','promote','demote','renumber-list','table-align','tick-all','untick-all','trim-trailing','tabs-to-spaces']) {
    const e = txItem(id).fx(t, null, null);
    const lf = e.text.replace(/\r\n|\r/g,'\n');
    for (const p of ['```md\n# in fence\n- a\n  b\n```','$$\n# not heading\na   +   b\n$$']) if (!lf.includes(p)) console.log(name, id, 'PROTECTED CHANGED', JSON.stringify(p).slice(0,30));
    if (!lf.replace(/^﻿/,'').startsWith('---\ntitle: "T"\n---\n')) console.log(name,id,'FM changed');
    if (t.startsWith('﻿') !== e.text.startsWith('﻿')) console.log(name,id,'BOM changed');
    const eols = new Set(e.text.match(/\r\n|\r|\n/g)); if (eols.size>1) console.log(name,id,'mixed eols', [...eols].map(x=>JSON.stringify(x)).join());
  }
}
console.log('done');
