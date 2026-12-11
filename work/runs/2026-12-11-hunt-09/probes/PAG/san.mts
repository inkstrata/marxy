import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
const cases = [
 '<div>first</div>\n<div>second</div>\n',
 '<div align="center">\n<h1>Title</h1>\n<p>sub</p>\n</div>\n',
 '<details>\n<summary>Sum</summary>\n\nbody para\n\n</details>\n',
 '<center>Hello</center>\n\n<section><p>a</p></section>\n',
 'Text <kbd>Ctrl</kbd>+<kbd>C</kbd> and <br> <span>s</span> <mark>m</mark>\n',
 '<details><summary>raw</summary>hidden html</details>\n',
 '<!-- a comment -->\n\nvisible\n',
 '<p>one</p><p>two</p>\n',
];
for (const c of cases) { const r = renderSafeHtml(new TextEncoder().encode(c), {file:'t.md'} as any); console.log(JSON.stringify(c),'\n  ',JSON.stringify(r.html.replace(/ data-marxy-[se]="\d+"/g,'')), '\n   removed:', r.removed.map(x=>x.what+':'+(x.name??'')+(x.on?'@'+x.on:'')).join(',')); }
