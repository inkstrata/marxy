import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
const ids = (md) => [...renderSafeHtml(md, { file: 't.md' }).html.matchAll(/<h\d[^>]* id="([^"]*)"/g)].map((m) => m[1]);
console.log('foo/bar{#foo}/foo   ', JSON.stringify(ids('# Foo\n\n# Bar {#foo}\n\n# Foo\n')));
console.log('a{#b}/B             ', JSON.stringify(ids('# A {#b}\n\n# B\n')));
console.log('x{#s}/x{#s}         ', JSON.stringify(ids('# X {#s}\n\n# Y {#s}\n')));
console.log('escaped \\{#x}       ', JSON.stringify(ids('# Hash \\{#x}\n')));
console.log('{#Top}              ', JSON.stringify(ids('# Top {#Top}\n\n# TOP\n')));
