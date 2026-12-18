import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
import * as reg from '../../../../../packages/core/src/transforms/registry.ts';
const ids = (reg as any).TRANSFORMS?.map((t:any)=>t.id) ?? Object.keys(reg);
console.log(ids.join(' '));
const cases: Record<string,string> = {
 heading: '# Area of $\\pi r^2$ "x" -- y...\n\nbody\n',
 cell: '| a | b |\n|---|---|\n| $A"b"--c...$ **B** | "q" -- r |\n',
 setext: 'Title $A "q"$ here\n=====\n\ntext\n',
 emph: 'a *b $X "y"$ c* d\n',
 link: '[txt $X "y"$](http://a/B)\n',
 list: '- item $X "y" -- z$ and "q"\n',
 quote: '> quote $X "y"$ "z"\n',
 dollar2: 'cost $5 and $6 "q"\n',
 block: '$$\nX "y" -- z\n$$\n\n"after"\n',
};
for (const id of ['upper','lower','smart-punct','straight-punct','strip-bold','strip-citations','strip-emoji']) for (const [k,t] of Object.entries(cases)) {
  let o; try { o = runTransform(id, t); } catch(e:any){ o='ERR '+e.message }
  const maths = t.match(/\$[^$\n]+\$|\$\$[\s\S]*?\$\$/g) ?? [];
  const lost = maths.filter(m => !String(o).includes(m) && !(k==='dollar2'));
  if (lost.length) console.log(id, k, 'LOST', JSON.stringify(lost), '->', JSON.stringify(o));
}
