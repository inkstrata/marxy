import { TRANSFORMS } from '../../../../../packages/core/src/transforms/registry.ts';
for (const s of ['b\nc\na', 'b\r\nc\r\na', 'b\rc\ra', 'b\nc\nb', 'b\r\nc\r\nb', '﻿b\r\nc\r\na', 'a\n\nb', 'x\r\n\r\ny']) {
  for (const id of ['sort','sort-unique','dedupe','reverse','join','number','to-bullets','quote','indent','unnumber']) {
    const o = TRANSFORMS.find(t=>t.id===id).fn(s);
    console.log(id.padEnd(11), JSON.stringify(s).padEnd(22), JSON.stringify(o));
  }
}
