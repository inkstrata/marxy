import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
const cases: [string,string][] = [
 ['smart-punct','[r](report_2020-2021.pdf) and <http://x.com/a...b> and ![i](img_1-2.png "t")\n'],
 ['smart-punct','<!-- see 1-2 -->\n\ntext &mdash; "x"\n'],
 ['straight-punct','[W](https://en.wikipedia.org/wiki/Foo–Bar) <https://x.com/a…b>\n'],
 ['collapse-blank','<pre>\na\n\n\n\nb   \n</pre>\n'],
 ['strip-bold','[a](http://x.com/a**b**c) <a title="**x**">k</a>\n'],
 ['strip-citations','<a href="x[1]">k</a> and ![alt[1]](u) text[1]\n'],
 ['to-slack','# Title {#my-id}\n\nA<br>B and [a|b](http://x?a=1&b=2) &amp;lt; <http://x.com/a>\n'],
 ['to-jira','# Title {#my-id}\n\nA<br>B and [a|b](http://x?a=1&b=2) <http://x.com/a> !x! \n\n<!-- c -->\n'],
 ['to-plain','# T {#id}\n\n[a](http://x "title") ![pic](p.png) &copy; <b>x</b>\n'],
 ['lower','<a href="README.md#Section-A">Go</a> and <img src="Pic.PNG" alt="X">\n\n[Ref]: http://X.com/A "Title"\n'],
 ['lower','[Link][Ref] ![A](B.PNG) [^Note]\n\n[^Note]: N\n'],
 ['title-headings','# my page {#Sec-id}\n'],
 ['unwrap','a <!-- x\ny --> b\nc\n'],
 ['strip-emoji','# T {#🚀-x}\n\n[a](http://x/🚀)\n'],
];
for (const [id,t] of cases){ console.log('==',id,JSON.stringify(t)); console.log(JSON.stringify(runTransform(id,t))); }
