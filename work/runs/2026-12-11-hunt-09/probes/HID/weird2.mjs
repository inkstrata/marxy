import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
for (const id of ['sec:intro','my.id','1st','a_b','a/b','a+b','a~b','é','a(b)']) {
  const { html } = renderSafeHtml(`# Intro {#${id}}\n\n[l](#${id})\n`, { file: 't.md' });
  console.log(id.padEnd(10), (html.match(/<h1[^>]*>/) ?? [''])[0].replace(/ data-marxy-[se]="\d+"/g,''));
}
