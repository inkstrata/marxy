import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { headingStartsById, fragmentId } from '../../../../../packages/core/src/render/heading-ids.ts';
import { slugOf } from '../../../../../apps/desktop/src/left/doc-model.ts';
const cases = {
 punct: '# !!!\n\n# ???\n\n# Intro\n',
 code: '# `---`\n\n# `a_b`\n\n# a_b\n',
 emoji: '# 🚀 Launch\n\n# Café ÜBER\n\n# 日本語 Title\n\n# Ünï\n',
 authoredDup: '# Foo\n\n# Bar {#foo}\n\n# Foo\n',
 reserved: '# Bar {#marxy-x}\n\n# Marxy x\n\n# Top {#Top}\n',
 dupSuffix: '# a\n\n# a\n\n# a-1\n',
 percent: '# 100% sure\n\n# a%20b\n',
 emptyAuth: '# {#x}\n\n# {#x}\n',
};
for (const [k, md] of Object.entries(cases)) {
  const { html } = renderSafeHtml(md, { file: 't.md' });
  const ids = [...html.matchAll(/<h\d[^>]* id="([^"]*)"/g)].map(m=>m[1]);
  const doc = parseMarkdown(md,{file:'t.md'});
  const starts = [...headingStartsById(doc).keys()];
  const heads = [...md.matchAll(/^# (.*)$/gm)].map(m=>m[1]);
  console.log(k, JSON.stringify({ids, starts, outline: heads.map(slugOf), frag: ids.map(i=>fragmentId('#'+encodeURIComponent(i)))}));
}
