import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
const L: [string,string][] = [
 ['smart-punct','<a href="http://x" title="a">t</a> "q"\n'],
 ['smart-punct','<img src="a.png" alt="x"> and "q"\n'],
 ['smart-punct','Text <span>"a"</span>\n'],
 ['smart-punct','<div class="a b">\n"q"\n</div>\n\n"after"\n'],
 ['smart-punct','Say "hi" to <b class="z">them</b>\n'],
 ['demote','# A\n\n## B\n\nSub\n---\n\ntext\n'],
 ['title-headings','the setext here\n=====\n\n# an atx one\n'],
 ['sentence-headings','The Setext Here\n=====\n'],
 ['promote','Sub\n---\n\n## x\n'],
];
for (const [id,s] of L) console.log(id.padEnd(15),JSON.stringify(s),'\n    ->',JSON.stringify(runTransform(id,s)));
