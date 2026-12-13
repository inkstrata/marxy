import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
const cases = [
 'It costs $5 and $6 total.\n',
 'Pay $5, get $10 back.\n',
 'Tickets: $20 each, or $35 for two.\n',
 'Shell: echo $HOME and $PATH here\n',
 'a $x$1 b\n',
 'one $ two $ three\n',
 'line $a\nb$ c\n',
 '$$ x $$ inline and $$a$$\n',
 'Cost \\$5 and \\$6.\n',
 '`$5` and `$6` and $5 and $6\n',
 '| p |\n|--|\n| $5 | $6 |\n',
 '- $5\n- $6\n',
];
for (const c of cases) { const r = renderSafeHtml(new TextEncoder().encode(c), {file:'t.md'} as any); console.log(JSON.stringify(c),'\n  ',r.html.replace(/ data-marxy-[se]="\d+"/g,'').replace(/\n/g,' ')); }
