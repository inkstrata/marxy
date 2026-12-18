import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
const L: [string,string][] = [
 ['smart-punct','See [r](file_2020-2021.pdf) and <http://x.com/a...b>.\n'],
 ['smart-punct','Range 2020-2021 and wait...\n'],
 ['smart-punct','<!-- see 1-2 -->\n'],
 ['straight-punct','[W](https://en.wikipedia.org/wiki/Foo–Bar) <https://x.com/a…b> “q”…\n'],
 ['title-headings','# fish &amp; chips {#my-id}\n'],
 ['sentence-headings','# Setup Guide {#Setup}\n\n[x](#Setup)\n'],
 ['collapse-blank','<pre>\na\n\n\n\nb\n</pre>\n'],
 ['collapse-blank','```\na\n\n\n\nb\n```\n\n\n\nc\n'],
 ['strip-bold','[a](http://x.com/a**b**c) <a title="**x**">k</a> **bold**\n'],
 ['strip-citations','<a href="x[1]">k</a> ![alt[1]](u) text[1]\n'],
 ['strip-emoji','# T {#🚀-x}\n\n[a](http://x/🚀) hi 🚀\n'],
];
for (const [id,s] of L) console.log(id.padEnd(16),JSON.stringify(s),'\n    ->',JSON.stringify(runTransform(id,s)));
