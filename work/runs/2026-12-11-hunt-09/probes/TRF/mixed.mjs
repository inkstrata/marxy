import { TRANSFORMS } from '../../../../../packages/core/src/transforms/registry.ts';
import { txItem } from '../../../../../apps/desktop/src/left/transforms-model.ts';
const t = '# T\r\n\r\n\r\n\r\npara one\r\nsecond\r\n\r\n- a\n- b\n- a\n\n"q" -- z\n';
const show = (s) => JSON.stringify(s);
for (const id of ['collapse-blank','strip-hr','dedupe','smart-punct','unwrap','sort','join']) {
  const tr = TRANSFORMS.find(x=>x.id===id); console.log('core', id, show(tr.fn(t)));
}
for (const id of ['dedupe-lines','sort-lines','unwrap']) { const e = txItem(id).fx(t,null,null); console.log('panel', id, e.c, e.d, show(e.text)); }
