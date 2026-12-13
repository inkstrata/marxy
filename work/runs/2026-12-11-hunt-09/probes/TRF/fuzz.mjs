import { TRANSFORMS } from '../../../../../packages/core/src/transforms/registry.ts';
import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
const enc = new TextEncoder();
const protectedOf = (s) => {
  const lf = s.replace(/^﻿/, '');
  const doc = parseMarkdown(enc.encode(lf), { file: 'x.md' });
  const out = [];
  const walk = (n) => { if (['codeBlock','mathBlock','frontmatter'].includes(n.type)) out.push(n.type + ':' + (n.value ?? '')); for (const c of n.children ?? []) walk(c); };
  walk(doc); return out;
};
const pieces = [
 '---\ntitle: "A  b"\nx: [1,  2]\n---\n',
 '# Head  ing\n', '## Sub *x*\n', 'Plain  "text" -- here...  \n', 'wrapped line one\nwrapped line two\n',
 '- item  1\n- item 2\n  more\n', '* star\n+ plus\n', '1. one\n3. two\n', '> quote  "q"\n> more\n', '> ```\n> "c" -- d   \n> ```\n',
 '- li\n\n  ```sh\n  $ ls -la   \n  # c\n  ```\n', '```js\nlet a  =  "x";  // -- ...\n# not\n- no\n```\n', '~~~\nt   t\n~~~\n', '````\n```\nin\n```\n````\n',
 '$$\nx  =  "y"\n- z\n$$\n', '$$ a  +  b $$\n', '    indented  code "x"\n', '| a | b |\n|---|---|\n| "1" | `x` |\n', '***\n', '---\n', '\n', '\n\n\n', '- [ ] t\n- [x] u\n',
 'Setext\n======\n', 'text `c  "x"` and $m  "q"$ end  \n', '<div>\n"x"  --\n</div>\n', '[a]: http://X.com/A  "T"\n', '```\nunclosed fence "x" --\n',
 '[^1]: note  "x"\n', ':smile: 😀 text[1] **bold**\n',
];
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const bad = new Map();
for (let n = 0; n < 1500; n++) {
  const k = 3 + Math.floor(rnd() * 5); let s = '';
  for (let i = 0; i < k; i++) s += pieces[Math.floor(rnd() * pieces.length)];
  const eol = ['\n','\r\n','\r'][n % 3]; s = s.replace(/\n/g, eol);
  if (n % 7 === 0) s = '﻿' + s;
  let before; try { before = protectedOf(s.replace(/\r\n|\r/g,'\n')); } catch { continue; }
  for (const t of TRANSFORMS) {
    if (!t.outsideCode) continue;
    let o; try { o = t.fn(s); } catch (e) { bad.set(t.id+'|THROW', [s, e.message]); continue; }
    if (t.kind === 'edit' && s.startsWith('﻿') !== o.startsWith('﻿')) bad.set(t.id+'|BOM', [s, o]);
    let after; try { after = protectedOf(o.replace(/\r\n|\r/g,'\n')); } catch { continue; }
    // every protected value of before must be in after (as multiset)
    const a = [...after]; let miss = null;
    for (const p of before) { const i = a.indexOf(p); if (i < 0) { miss = p; break; } a.splice(i, 1); }
    if (miss !== null && !bad.has(t.id + '|PROT')) bad.set(t.id + '|PROT', [s, o, miss]);
    if (a.length) { if (!bad.has(t.id + '|NEW')) bad.set(t.id + '|NEW', [s, o, a[0]]); }
  }
}
for (const [k, v] of bad) console.log(k, '\n  IN ', JSON.stringify(v[0]).slice(0, 300), '\n  OUT', JSON.stringify(v[1]).slice(0, 300), '\n  ', JSON.stringify(v[2]).slice(0,120));
console.log('done', bad.size);
