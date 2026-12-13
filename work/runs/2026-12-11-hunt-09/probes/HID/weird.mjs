import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
for (const md of ['# X {#a"b}\n','# X {#a<b>c}\n','# X {#日本}\n','# X {#' + 'a'.repeat(300) + '}\n','# ' + 'word '.repeat(80) + '\n', '# X {#a&amp;b}\n', '# X {#a%20b}\n', '# X {#Doc}\n', '# Doc\n']) {
  const { html } = renderSafeHtml(md, { file: 't.md' });
  console.log(JSON.stringify(md.slice(0, 30)), '=>', (html.match(/<h1[^>]*>/) ?? [''])[0].slice(0, 90));
}
