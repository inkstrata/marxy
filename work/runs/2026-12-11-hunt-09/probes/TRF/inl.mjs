import { TRANSFORMS } from '../../../../../packages/core/src/transforms/registry.ts';
const cases = {
 inlineCode: 'Say `"a" -- b...  c **x** :smile: [1]` end',
 inlineMath: 'Say $"a" -- b...  c **x** [1]$ end and $$"q" -- z$$ ok',
 inlineMath2: 'Price $5 and "x" -- y... then $6 end',
 nestedFence: '- item\n\n  ```\n  "a" -- b...   \n  # h\n  ```\n\n- next  \n',
 tilde: '~~~\n"a" -- b...  \n~~~\n\n"b" -- c\n',
 longFence: '````md\n```\n"a" -- b  \n```\n````\n"z" -- y\n',
 mathBlockInList: '1. a\n\n   $$\n   "x" -- y   \n   $$\n',
 fmOnly: '---\na:  "b" -- c\n---\n"x" -- y\n',
 fmCRLF: '---\r\na:  "b" -- c\r\n---\r\n"x" -- y\r\n',
 indentedCode: 'para\n\n    "code" -- here   \n    # nope\n\n"after" -- z\n',
 html: '<div>\n"a" -- b  \n</div>\n\n"c" -- d\n',
};
for (const t of TRANSFORMS) {
  if (!t.outsideCode) continue;
  for (const [k, v] of Object.entries(cases)) {
    for (const eol of ['\n','\r\n','\r']) {
      const inp = v.replace(/\n/g, eol);
      const o = t.fn(inp);
      if (o === inp) continue;
      console.log(`${t.id} [${k}] ${JSON.stringify(eol)}: ${JSON.stringify(o)}`);
    }
  }
}
