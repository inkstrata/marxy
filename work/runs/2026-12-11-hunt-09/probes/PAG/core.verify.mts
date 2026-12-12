import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { partsOf } from '../../../../../packages/core/src/reading/parts.ts';
import { revealMarks } from '../../../../../apps/desktop/src/depths/reveal-marks.ts';
const enc = new TextEncoder();
const R = (s: string) => renderSafeHtml(enc.encode(s), {file:'t.md'} as any);
const strip = (h: string) => h.replace(/ data-marxy-[se]="\d+"/g,'').replace(/\n/g,'\\n');
const show = (t: string, s: string) => console.log(t, JSON.stringify(s), '\n   ', strip(R(s).html));
console.log('## PAG-01');
show('math', 'Total: $3 and $4.\n'); show('math', 'costs $100 or $200\n'); show('math','ok $x$ fine\n');
console.log('## PAG-02');
show('foot', 'x[^a] y[^a]\n\n[^a]: note\n\n[^z]: orphan\n');
console.log('## PAG-03/10');
for (const s of ['```sh\n$ ls\n```\n','```\n$ ls\nout\n```\n','```\n$ a\n$ b\nout\n```\n','```\n@@ at\n```\n','```\ntext\n--- t\n+++ u\n```\n','```\n{"a":1,}\n```\n','```\n{"a":1}\n```\n']) {
  const b = enc.encode(s); for (const p of partsOf(parseMarkdown(b,{file:'t.md'}), b)) console.log(JSON.stringify(s), p.guess, p.reasons.join(' / '));
}
console.log('## PAG-05');
for (const s of ['<details><summary>raw</summary>hidden</details>\n','<div>a</div><div>b</div>\n','<center>Hello</center>\n']) show('html', s);
console.log('## PAG-06');
for (const s of ['---\ndate: null\npublished: 2026-03-03\n---\n# T\n','---\ndate: 2026-09-14 # when\n---\n# T\n']) { const h=R(s).html; console.log(JSON.stringify(s),'\n   ',strip(h).slice(0,500)); }
console.log('## PAG-08');
show('q','He said "\'nested\' quote" and —"y" and \'90s and 3"x5"\n');
console.log('## PAG-09');
for (const s of ['Math $x^2$ end.\n','Note[^1] x.\n\n[^1]: The note.\n','> [!NOTE]\n> Heads up\n','a  \nb\\\nc\n']) { const b=enc.encode(s); console.log(JSON.stringify(s), JSON.stringify(revealMarks(parseMarkdown(b,{file:'t.md'}), b).map((m:any)=>m.text))); }
