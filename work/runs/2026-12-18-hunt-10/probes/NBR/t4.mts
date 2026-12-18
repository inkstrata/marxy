import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
const show = (label: string, md: string) => console.log(label.padEnd(10), JSON.stringify(renderSafeHtml(md).html.replace(/data-marxy-[se]="\d+"/g,'').replace(/\s+/g,' ').slice(0,420)));
const srcs: [string,string][] = [
 ['fn', 'Note[^a] here\n\n[^a]: body\n'],
 ['html-a', 'Go <a href="http://x.com/y">here</a> now\n'],
 ['ent', 'caf&eacute; &amp; &nbsp;x\n'],
 ['hid', '# Head {#my-id}\n\n[x](#my-id)\n'],
 ['img', '<img src="a/pic.png" alt="d">\n\ntext <em class="c">e</em>\n'],
];
for (const [k, s] of srcs) {
  show(k+' src', s);
  show(k+' up', runTransform('upper', s));
}
