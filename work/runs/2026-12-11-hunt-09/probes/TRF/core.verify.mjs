import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
const show = (l, v) => console.log(l, JSON.stringify(v));
// TRF-01 own input
show('upper $x$', runTransform('upper', 'Let $x + y$ be a "sum" -- ok\n'));
show('smart $a--b$', runTransform('smart-punct', 'so $a -- "b"$ holds\n'));
show('strip-bold', runTransform('strip-bold', 'so $**a**$ and **b**\n'));
show('upper $$ block', runTransform('upper', 'a\n\n$$\nx = y\n$$\n'));
// TRF-02 own mixed file
const mixed = 'a\r\nb\r\n\r\n\r\n\r\nc\n- x\n- y\n- x\n';
for (const id of ['collapse-blank', 'dedupe', 'unique', 'unwrap']) {
  const o = runTransform(id, mixed); if (o !== mixed) show('mixed ' + id, o);
}
const m2 = 'one\ntwo\nthree\nfour\r\nfive\r\n';
show('mixed unique', runTransform('unique', m2.replace('three','one')));
// TRF-05
show('tabs plain', runTransform('tabs-to-spaces', '\tx\n\tx\n'));
show('tabs bom', runTransform('tabs-to-spaces', '﻿\tx\n\tx\n'));
