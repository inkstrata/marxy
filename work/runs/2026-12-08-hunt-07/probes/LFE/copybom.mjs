import { createBuffer, parseMarkdown, textOf, copyAsFromOperation, COPY_TARGETS } from '../../../../../packages/core/src/index.ts';
const enc = new TextEncoder();
const bytes = enc.encode('﻿# Title\r\n\r\nbody *x*\r\n');
const buffer = createBuffer('a.md', bytes);
const doc = parseMarkdown(bytes, { file: 'a.md' });
console.log('doc.src', doc.src, 'buffer.bom', buffer.bom);
const text = textOf(buffer, doc.src);
console.log('textOf whole starts with FEFF:', text.charCodeAt(0) === 0xfeff, JSON.stringify(text.slice(0, 6)));
const copy = copyAsFromOperation({ document: doc, range: doc.src, text }, { path: 'a.md' });
console.log('markdown starts FEFF:', copy.markdown().charCodeAt(0) === 0xfeff);
for (const t of COPY_TARGETS) {
  try {
    const r = t.id === 'markdown' ? copy.markdown() : t.id === 'plain' ? copy.plain() : null;
    if (r !== null) console.log(t.id, JSON.stringify(typeof r === 'string' ? r : r.text).slice(0, 80));
  } catch (e) { console.log(t.id, 'ERR', e.message); }
}
console.log('plain', JSON.stringify(copy.plain()));
