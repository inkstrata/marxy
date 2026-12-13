import { TRANSFORMS } from '../../../../../packages/core/src/transforms/registry.ts';
const t = '---\ntitle: "T"\ntags: [a]\n---\n\n# Head\n\nSome text with `code  x` and $a  +  b$ here and a long line that goes on and on past the eighty column mark for sure yes indeed.\nsecond line of para\n\n```js\nconst a = 1;   \n    # x\n```\n\n$$\nx  +  y\n$$\n\n* one\n+ two\n- three\n\n### Deep\n\n1. a\n1. b\n';
for (const id of process.argv.slice(2)) { const tr = TRANSFORMS.find(x=>x.id===id); console.log('=====', id, tr.kind); console.log(tr.fn(t.replace(/\n/g,'\r\n')).replace(/\r/g,'␍')); }
