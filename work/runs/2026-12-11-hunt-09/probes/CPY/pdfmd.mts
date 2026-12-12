import { pdfMarkdown, pdfPlainText } from '../../../../../packages/core/src/viewer/pdf.ts';
import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
const pages = ['Total due\n=========\nItem   5\n----------\n    indented code line\n| a | b |\n|---|---|\n| 1 | 2 |\n&copy; 2024  <b>x</b>', 'Page two'];
const md = pdfMarkdown('Report', pages);
console.log(md);
const doc = parseMarkdown(new TextEncoder().encode(md), { file: 'x.md' });
console.log(doc.children.map((n: any) => n.type + (n.depth ? n.depth : '')).join(' '));
