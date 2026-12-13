import { pdfMarkdown } from '../../../../../packages/core/src/viewer/pdf.ts';
import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
for (const [name, page] of Object.entries({
  setext: 'Amount owed\n-----------\n$40',
  indent: 'Ref:\n\n    code-ish line',
  pipes: 'a | b\n--|--\n1 | 2',
  entity: 'Fish &amp; chips &copy;',
  plain: 'Just words.\nTwo lines.',
})) {
  const md = pdfMarkdown(null, [page]);
  const doc = parseMarkdown(new TextEncoder().encode(md), { file: 'x.md' });
  console.log(name, JSON.stringify(md), '=>', doc.children.map((n: any) => n.type).join(' '));
}
