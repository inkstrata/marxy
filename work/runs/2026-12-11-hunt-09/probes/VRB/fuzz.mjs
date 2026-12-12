import { readFileSync, readdirSync } from 'node:fs';
import { parseMarkdown } from '../../../../../packages/core/src/index.ts';
import { removePart, movePart } from '../../../../../apps/desktop/src/changes/part-edits.ts';
const enc = new TextEncoder(), dec = new TextDecoder();
const docs = {
  a: '# T\n\nintro\n\n- a\n- b\n  - c\n  - d\n- e\n\n1. x\n2. y\n3. z\n\n> q1\n>\n> q2\n\n```js\ncode\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n## S\n\ntext\n- l1\n- l2\n\nend',
  b: '- [ ] t1\n- [x] t2\n\n  para in item\n- [ ] t3\n\n10. a\n11. b\n\n---\n\n> - qa\n> - qb\n\n<div>\nhtml\n</div>\n\ntext\n',
  c: 'a\r\n\r\n- x\r\n- y\r\n\r\n> q\r\n\r\n1. a\r\n   b\r\n2. c\r\n',
  d: 'para\n- a\n- b\n\nlazy\n> q\n\nHeading\n=======\n\nfoo\n***\nbar\n\n    code\n\n[ref]: http://x\n\nz\n',
  e: '1. a\n\n   para\n\n2. b\n\n   ```\n   code\n   ```\n3. c\n',
};
for (const f of readdirSync('fixtures/demo', { recursive: true })) if (String(f).endsWith('.md')) docs['demo/' + f] = readFileSync('fixtures/demo/' + f, 'utf8');
const BLOCKS = new Set(['heading','paragraph','blockquote','list','listItem','codeBlock','htmlBlock','thematicBreak','table','mathBlock','footnoteDefinition','frontmatter','definition']);
const types = (n, out = []) => { out.push(n.type + (n.level ?? '')); for (const c of n.children ?? []) types(c, out); return out; };
const walk = (n, f, parent) => { f(n, parent); for (const c of n.children ?? []) walk(c, f, n); };
const ms = (a) => a.slice().sort().join(',');
const bad = new Map();
for (const [name, text] of Object.entries(docs)) {
  const bytes = enc.encode(text);
  const doc = parseMarkdown(text, { file: 'x.md' });
  walk(doc, (n, parent) => {
    if (!BLOCKS.has(n.type) || !parent) return;
    for (const op of ['rm', 'up', 'down']) {
      let sp;
      try { sp = op === 'rm' ? removePart(doc, bytes, n, n) : movePart(doc, bytes, n, n, op === 'up' ? -1 : 1); } catch (e) { console.log('THROW', name, n.type, op, e.message); continue; }
      if (!sp) continue;
      const out = new Uint8Array(bytes.length - (sp.range.end - sp.range.start) + sp.replacement.length);
      out.set(bytes.subarray(0, sp.range.start)); out.set(sp.replacement, sp.range.start); out.set(bytes.subarray(sp.range.end), sp.range.start + sp.replacement.length);
      const nt = dec.decode(out);
      const after = types(parseMarkdown(nt, { file: 'x.md' }));
      const before = types(doc);
      let want = before;
      if (op === 'rm') { const rm = types(n); want = before.slice(); for (const t of rm) { const i = want.indexOf(t); if (i >= 0) want.splice(i, 1); } }
      if (ms(want) !== ms(after)) {
        const key = `${op} ${n.type}`;
        bad.set(key, (bad.get(key) ?? 0) + 1);
        if ((bad.get(key)) <= 2) console.log(`BAD ${name} ${op} ${n.type}@${n.src.start}\n  in : ${JSON.stringify(text.slice(Math.max(0, sp.range.start - 25), sp.range.end + 25))}\n  out: ${JSON.stringify(nt.slice(Math.max(0, sp.range.start - 25), sp.range.start + sp.replacement.length + 25))}\n  want ${ms(want).length} got ${ms(after).length}`);
      }
    }
  });
}
console.log([...bad]);
