import { txItem, changedOld } from '../../../../../apps/desktop/src/left/transforms-model.ts';
const base = ['red','blue','blue','green','red','pink','pink','tan'].join('\n') + '\n';
for (const [n, eol] of [['lf','\n'],['crlf','\r\n'],['cr','\r']]) {
  const t = base.replace(/\n/g, eol);
  for (const id of ['dedupe-lines']) {
    const e = txItem(id).fx(t, null, null);
    console.log(n, id, 'c', e.c, 'd', e.d, 'marked', JSON.stringify(changedOld(t, e.text)));
  }
}
// TRF-05 with escapes
const f = (t) => JSON.stringify(txItem('tabs-to-spaces').fx(t, null, null).text);
console.log('tabs plain', f('\tx\n\tx\n'));
console.log('tabs bom  ', f('﻿\tx\n\tx\n'));
console.log('tabs bom mid-line', f('﻿ab\tx\n'), f('ab\tx\n'));
// TRF-02 through model on mixed file
const mixed = '# T\r\n\r\n\r\n\r\npara one\r\nsecond\r\n\r\n- a\n- b\n\ntext\n';
const e = txItem('collapse-blank')?.fx?.(mixed, null, null);
console.log('mixed collapse', e && JSON.stringify(e.text), e && e.c);
