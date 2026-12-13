import { parseMarkdown } from '../../../../../packages/core/src/index.ts';
import { dedupeLines } from '../../../../../packages/core/src/operations/index.ts';
const enc = new TextEncoder(), dec = new TextDecoder();
for (const text of ['a\n\nb\n\na\n\ntail\n', 'a\r\n\r\nb\r\n\r\na\r\n\r\nc', '- a\n- b\n\n- a\n\ntail\n', '> a\n> b\n> a\n\ntail\n', 'a\n\n\na\n\nz\n', '# h\n\nx\n\n# h\n\nz\n']) {
  const doc = parseMarkdown(text, { file: 'x.md' });
  const end = doc.children.at(-2)?.src.end ?? 0; const range = { file: 'x.md', start: 0, end };
  const base = { document: doc, range };
  if (!dedupeLines.canApply(base)) { console.log(JSON.stringify(text), 'cannot'); continue; }
  const t = dec.decode(enc.encode(text).subarray(0, end));
  const r = dedupeLines.run({ ...base, text: t });
  console.log(JSON.stringify(text), '->', JSON.stringify(r.replacement + text.slice(end)));
}
