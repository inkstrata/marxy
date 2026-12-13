import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
const enc = new TextEncoder();
const cases: Record<string,string> = {
 smart: 'He said "run `x`" and `y`\'s \'quoted\' -- dash --- em... "`a`" it\'s 5\'10" and `a`--`b` (c) (C) (tm) 1/2 "unclosed\n',
 smart2: '"**bold**" and *"it"* and ["link"](http://a.b) and <kbd>"x"</kbd> and ~~"s"~~ and `"code"` and "a\\"b"\n',
 hard: 'line one  \nline two\\\nline three\nline four<br>five\n',
 nested: '- a\n  - b\n    - c\n  1. d\n- [ ] t\n  - [x] u\n\n1. one\n   > quote\n   > > deep\n2. two\n10) ten\n',
 task: '- [ ] a\n- [x] b\n- [X] c\n-  [ ] d\n- [] e\n* [ ]f\n1. [ ] g\n',
 alert: '> [!NOTE]\n> hi\n\n> [!warning] x\n> y\n\n> [!TIP]\n\n> [!NOTE]\n> > [!TIP]\n> > nested\n\n> text\n> [!NOTE]\n',
 foot: 'a[^1] b[^x] c[^1] d[^missing]\n\n[^1]: one\n[^x]: two\n    more\n\n[^unused]: u\n',
 table: '| a | b | c |\n|:--|:-:|--:|\n| 1 | 2 | 3 |\n| `x|y` | \\| | **b** |\n| short |\n| 1 | 2 | 3 | 4 |\n',
 math: 'Inline $x^2$ and $a$ $5 and $6 and \\$7 and $$y$$ end\n\n$$\n\\int_0^1 x\\,dx\n$$\n\n$ spaced $ and $`code`$ and $1+1=2$.\n',
 img: '![a](missing.png) ![b](./img/ok.png "t") ![c](<sp ace.png>) ![d](../../etc/passwd) ![e](https://x.test/a.png) ![f](file:///c:/x.png) ![](x.png)\n',
};
for (const [k,v] of Object.entries(cases)) {
  const bytes = enc.encode(v);
  const r = renderSafeHtml(bytes, {file:'t.md'} as any);
  console.log('==',k); console.log(r.html); if (r.removed?.length) console.log('removed', JSON.stringify(r.removed));
}
