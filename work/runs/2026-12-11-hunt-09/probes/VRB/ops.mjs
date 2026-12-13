import { parseMarkdown } from '../../../../../packages/core/src/index.ts';
import { MUTATING_OPERATIONS } from '../../../../../packages/core/src/operations/index.ts';
const enc = new TextEncoder(), dec = new TextDecoder();
const docs = {
  qlist: '> 1. a\n> 1. b\n>    - x\n> 1. c\n\n> - b\n> - a\n> - c\n\n> | a | b |\n> |--|--|\n> | long cell | x |\n\n> ```json\n> {"a":1,"b":[1,2]}\n> ```\n',
  ilist: '- item\n\n  ```json\n  {"a":1,"b":[1,2]}\n  ```\n\n  ```yaml\n  a:   1\n  b:\n      - x\n  ```\n\n  | a | b |\n  |--|--|\n  | long cell | x |\n\n- z\n- y\n',
  ord: '3. c\n4. a\n   - n\n5. b\n\ntext\n\n- [ ] t\n- [x] u\n\n1) q\n1) p\n',
  crlf: '- b\r\n- a\r\n  more\r\n- c\r\n\r\n1. x\r\n1. y\r\n\r\n| a | b |\r\n|--|--|\r\n| 1 | 2 |\r\n\r\n```json\r\n{"a":1}\r\n```\r\n',
  dup: '- a\n- a\n- b\n\nline\nline\nother\n\n• one\n• two\n\n```markdown\n# H\n\ntext\n```\n',
  loose: '- b\n\n- a\n\n- c\n\n\n10. a\n10. b\n',
};
const types = (n, o = []) => { o.push(n.type + (n.level ?? '')); for (const c of n.children ?? []) types(c, o); return o; };
const walk = (n, f) => { f(n); for (const c of n.children ?? []) walk(c, f); };
const parse = (t) => parseMarkdown(t, { file: 'x.md' });
const bad = [];
for (const [name, text] of Object.entries(docs)) {
  const bytes = enc.encode(text); const doc = parse(text);
  walk(doc, (node) => {
    if (!node.src) return;
    for (const op of MUTATING_OPERATIONS) {
      const range = node.src;
      const base = { document: doc, node, range };
      let ok; try { ok = op.canApply(base); } catch (e) { console.log('canApply THROW', name, op.id, node.type, e.message); continue; }
      if (!ok) continue;
      const t = dec.decode(bytes.subarray(range.start, range.end));
      let r; try { r = op.run({ ...base, text: t }); } catch (e) { console.log('run THROW', name, op.id, node.type, e.message); continue; }
      if (r.replacement === t) continue;
      const out = dec.decode(bytes.subarray(0, range.start)) + r.replacement + dec.decode(bytes.subarray(range.end));
      const a = types(parse(out)).sort().join(), b = types(doc).sort().join();
      const eolIn = new Set(text.match(/\r\n|\r|\n/g)), eolOut = new Set(out.match(/\r\n|\r|\n/g));
      const eolBad = [...eolOut].some((e) => !eolIn.has(e));
      // idempotence for formatters
      let idem = true;
      if (/format|align|renumber|sort/.test(op.id)) {
        const d2 = parse(out); let n2 = null; walk(d2, (x) => { if (x.type === node.type && x.src.start === range.start) n2 ??= x; });
        if (n2) { const t2 = dec.decode(enc.encode(out).subarray(n2.src.start, n2.src.end)); try { if (op.canApply({ document: d2, node: n2, range: n2.src })) idem = op.run({ document: d2, node: n2, range: n2.src, text: t2 }).replacement === t2; } catch { idem = 'throw'; } }
      }
      if (a !== b && !/heading|move-section|unwrap/.test(op.id) || eolBad || idem !== true) bad.push(`${name} ${op.id} on ${node.type}@${range.start}: shape ${a === b ? 'same' : 'CHANGED'} eol ${eolBad ? 'BAD' : 'ok'} idem ${idem}\n   in : ${JSON.stringify(t.slice(0, 120))}\n   out: ${JSON.stringify(r.replacement.slice(0, 140))}`);
    }
  });
}
console.log(bad.join('\n') || 'clean');
