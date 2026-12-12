import { txItem, changedOld } from '../../../../../apps/desktop/src/left/transforms-model.ts';
const lines = ['alpha','beta','beta','gamma','beta','delta','alpha','epsilon','zeta','eta'];
const base = lines.join('\n') + '\n';
for (const [n, eol] of [['lf','\n'],['crlf','\r\n'],['cr','\r']]) {
  const t = base.replace(/\n/g, eol);
  const e = txItem('dedupe-lines').fx(t, null, null);
  console.log(n, 'dedupe-lines c', e.c, 'd', e.d, 'marked old lines', JSON.stringify(changedOld(t, e.text)));
}
