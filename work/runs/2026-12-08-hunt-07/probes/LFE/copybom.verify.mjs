import { createBuffer, parseMarkdown, textOf, copyAsFromOperation } from '../../../../../packages/core/src/index.ts';
for (const [name, s] of [['bom-lf', '\uFEFF# T\n\nbody\n'], ['bom-crlf', '\uFEFF# T\r\n\r\nbody\r\n'], ['nobom', '# T\n\nbody\n']]) {
  const bytes = new TextEncoder().encode(s);
  const buffer = createBuffer('a.md', bytes);
  const doc = parseMarkdown(bytes, { file: 'a.md' });
  const text = textOf(buffer, doc.src);
  const copy = copyAsFromOperation({ document: doc, range: doc.src, text }, { path: 'a.md' });
  console.log(name, 'src', JSON.stringify(doc.src), 'bom', buffer.bom, 'textOf FEFF', text.charCodeAt(0) === 0xfeff, 'markdown FEFF', copy.markdown().charCodeAt(0) === 0xfeff, 'plain FEFF', copy.plain().charCodeAt(0) === 0xfeff);
}
