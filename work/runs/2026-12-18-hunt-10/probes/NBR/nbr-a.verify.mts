import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
const cases: [string,string,string][] = [
 ['NBR-02 div','upper','<div class="note">\nsome text\n</div>\n'],
 ['NBR-02 img','upper','<img src="a/pic.png" alt="d">\n'],
 ['NBR-02 a','upper','Go <a href="http://x.com/y" title="t">here</a> c\n'],
 ['NBR-03 ent','upper','caf&eacute; &amp; &nbsp;x\n'],
 ['NBR-03 lower','lower','&AElig; &Eacute;\n'],
 ['NBR-04 up','upper','# Head {#my-id}\n\n[x](#my-id)\n'],
 ['NBR-04 low','lower','# Head {#My-Id}\n\n[x](#My-Id)\n'],
 ['NBR-07 script','upper','<script>var a = 1;</script>\n\ntext\n'],
 ['NBR-07 style','upper','<style>.a{color:red}</style>\n\ntext\n'],
];
for (const [k,t,s] of cases) {
  const o = runTransform(t as any, s);
  console.log(k, JSON.stringify(o));
  console.log('   html', JSON.stringify(renderSafeHtml(o).html.replace(/data-marxy-[se]="\d+"/g,'').replace(/\s+/g,' ').slice(0,300)));
}
