import { measure, groupsFor, txItem } from '../../../../../apps/desktop/src/left/transforms-model.ts';
const lines = [];
for (let i = 0; i < 40; i++) lines.push(`line ${i}  `);
lines.splice(10, 0, 'line 9  '); // dup
const base = lines.join('\n') + '\n';
for (const [name, eol, bom] of [['lf','\n',''],['crlf','\r\n',''],['cr','\r',''],['bomcr','\r','﻿'],['bomcrlf','\r\n','﻿']]) {
  const t = bom + base.replace(/\n/g, eol);
  for (const id of ['dedupe-lines','trim-trailing','sort-lines','eol-lf','final-newline','unwrap']) {
    const it = txItem(id); const e = it.fx(t, null, null);
    const exp = e.text.split(/\r\n|\r|\n/).length - t.split(/\r\n|\r|\n/).length;
    console.log(name, id, 'c=', e.c, 'd=', e.d, 'bomKept', e.text.startsWith('﻿') === t.startsWith('﻿'), 'eols', JSON.stringify([...new Set(e.text.match(/\r\n|\r|\n/g)??[])]));
  }
}
