import { test } from 'node:test';
import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { headingsOf } from '../../../../../packages/core/src/outline/outline.ts';
import { headingsFromMarkdown } from '../../../../../packages/core/src/index-model/entry.ts';
const docs: Record<string,string> = {
  setext: 'Title\n=====\n\nSub\n---\n\ntext\n',
  quote: '> # in quote\n\n- # in list\n\n1. ## numbered\n',
  indented: '    # code\n\n# real\n',
  tab: '#\ttabbed\n',
  tilde: '~~~\n# no\n~~~\n# yes\n',
  comment: '<!--\n# hidden\n-->\n# shown\n',
  tomlfm: '+++\ntitle = "x"\n+++\n# H\n',
  yamlfm_unclosed: '---\ntitle: x\n# H\n',
  yamlfm: '---\ntitle: x\n---\n# H\n',
  crlf: '# a\r\n\r\n## b\r\n',
  cr: '# a\r\r## b\r',
  bom: '\ufeff# a\n',
  emph: '# **Bold** and [link](x) `code`\n',
  esc: '# a \\#\n',
  closing: '# a ##\n# b#\n',
  nospace: '#nospace\n# ok\n',
  seven: '####### seven\n',
  empty: '#\n# \n## x\n',
  htmlblk: '<div>\n# inside\n</div>\n\n# after\n',
  nestedfence: '````\n```\n# no\n```\n````\n# yes\n',
  fenceinlist: '- ```\n  # in fence in list\n  ```\n# real\n',
  math: '$$\n# no\n$$\n# yes\n',
  indentedFence: '   ```\n# no\n   ```\n# yes\n',
  lazyquote: '> a\n# h\n',
  unicode: '# caf\u00e9 \u2603\n',
  linkref: '[a]: x\n# h\n',
  fm_title_only: '---\ntitle: Only FM\n---\ntext\n',
};
test('headings', () => {
  for (const [n, s] of Object.entries(docs)) {
    const bytes = new TextEncoder().encode(s);
    const mine = headingsFromMarkdown(bytes).map((h) => `${h.level}:${h.text}@${h.byteOffset}`);
    const doc = parseMarkdown(bytes);
    const real = headingsOf(doc).headings.map((h: any) => `${h.level}:${JSON.stringify(h.children?.map((c: any) => c.value ?? '').join('')).slice(1,-1)}@${h.src.start}`);
    const norm = (a: string[]) => a.map((x) => x.replace(/:.*@/, ':@'));
    const same = JSON.stringify(norm(mine)) === JSON.stringify(norm(real));
    console.log(same ? 'SAME' : 'DIFF', n, same ? '' : `\n   index: ${JSON.stringify(mine)}\n   parse: ${JSON.stringify(real)}`);
  }
});
