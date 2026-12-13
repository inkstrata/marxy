import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { revealMarks } from '../../../../../apps/desktop/src/depths/reveal-marks.ts';
const cases = ['Math $x^2$ and $$y$$ end.\n','Note[^1] x.\n\n[^1]: The note.\n','> [!NOTE]\n> Heads up\n','a  \nb\\\nc\n','<http://a.b> and \\*lit\\* and &amp; and [r][ref] and [c]\n\n[ref]: http://x.y\n[c]: http://z\n','~~~py\ncode\n~~~\n\n    indented\n\n***\n\nSetext\n===\n'];
for (const c of cases) { const b = new TextEncoder().encode(c); const m = revealMarks(parseMarkdown(b,{file:'t.md'}), b); console.log(JSON.stringify(c)); for (const x of m) console.log('   ',x.type,x.place,JSON.stringify(x.text),x.start+'-'+x.end); }
