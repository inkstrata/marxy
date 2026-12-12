import { parseMarkdown } from '../../../../../packages/core/src/index.ts';
const sh = (s) => { const d = parseMarkdown(s, { file: 'x.md' }); const w = (n) => n.type + (n.children?.length ? '(' + n.children.map(w).join(',') + ')' : ''); return d.children.map(w).join(' | '); };
for (const [n, a, b] of [
  ['ol-width', '9. a\n   - x\n10. b\n    - y\n\ntail\n', '9. b\n    - y\n10. a\n   - x\n\ntail\n'],
  ['fm', '---\ntitle: x\n---\n\npara\n', 'para\n\n---\ntitle: x\n---\n'],
  ['quote', 'text\n> q\n\ntail\n', '> q\ntext\n\ntail\n'],
  ['cell-rm', '| h | i |\n|---|---|\n| 1 | 2 |\n', '| i |\n|---|---|\n| 1 | 2 |\n'],
  ['cell-swap', '| h | i |\n|---|---|\n| 1 | 2 |\n', '| i || h \n|---|---|\n| 1 | 2 |\n'],
  ['body-cell-rm', '| h | i |\n|---|---|\n| 1 | 2 |\n', '| h | i |\n|---|---|\n| 2 |\n'],
]) console.log(n, '\n  before:', sh(a).slice(0, 150), '\n  after :', sh(b).slice(0, 150));
