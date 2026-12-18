import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
const T: [string,string][] = [
 ['upper','See [the doc](http://a.com/Path#Frag "Title") ok\n'],
 ['upper','See <http://a.com/Path> and http://a.com/Path ok\n'],
 ['upper','See [ref][Lbl] ok\n\n[Lbl]: http://a.com/p\n'],
 ['upper','![alt text](img/Pic.png) ok\n'],
 ['upper','Note[^a] here\n\n[^a]: body\n'],
 ['upper','# Head {#my-id}\n\n[x](#my-id)\n'],
 ['upper','[x](#My-Id) and [y](#my-id)\n'],
 ['upper','a <span class="x">b</span> c\n'],
 ['upper','text<br/>more &amp; &copy; end\n'],
 ['lower','Note[^A] here\n\n[^A]: body\n'],
 ['title-headings','# see [the doc](http://a.com/Path) and `code` in a\n'],
 ['title-headings','# a note[^1] on x\n\n[^1]: n\n'],
 ['slug','# Hello World $x$\n'],
];
for (const [id,t] of T) { let o; try{o=runTransform(id,t)}catch(e:any){o='ERR '+e.message} console.log(id.padEnd(16), JSON.stringify(t), '\n   ->', JSON.stringify(o)); }
