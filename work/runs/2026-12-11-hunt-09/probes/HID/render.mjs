import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { outlineFrom } from '../../../../../packages/core/src/outline/outline.ts';
import { plainHeadingText } from '../../../../../packages/core/src/reading/heading-scan.ts';
const cases = [
 '## Setup {#my-setup}\n',
 '## Setup {#a b}\n',
 '## Setup {#}\n',
 '# ![logo](a.png) Title\n',
 '# Uses $x^2$ here\n',
 '# Note[^1]\n\n[^1]: x\n',
 '# A <kbd>B</kbd> C\n',
 '# Tom & Jerry &amp; Co\n',
 '# C++ & C#\n',
 'Setext\n======\n\nSecond\n------\n',
 '> # Quoted\n\n- # In list\n\n# Quoted\n\n# In list\n',
 '# A  B\t C\n',
 '# `code` and **bold** and [link](http://x)\n',
 '# Caf\u00e9\n\n# Cafe\u0301\n',
 '# 1. Intro\n\n# 1. Intro\n',
 '# a\\_b\n',
 '# \\# hash \\{#x}\n',
 '## <span id="q">Raw</span>\n\n[x](#q)\n',
];
for (const md of cases) {
  const { html } = renderSafeHtml(md, { file: 't.md' });
  const hs = [...html.matchAll(/<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/g)].map(m=>(m[2].match(/ id="([^"]*)"/)?.[1] ?? '(none)') + ' <= ' + m[3].replace(/<[^>]+>/g,'').slice(0,40));
  const o = outlineFrom(parseMarkdown(md,{file:'t.md'})).map(e=>e.text);
  console.log(JSON.stringify(md), '\n   html:', JSON.stringify(hs), '\n   outline:', JSON.stringify(o), 'scan:', JSON.stringify(md.split('\n').filter(l=>/^#/.test(l)).map(l=>plainHeadingText(l.replace(/^#+\s*/,'')))));
}
