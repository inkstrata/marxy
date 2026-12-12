import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
const cases = [
 "In the '90s, rock 'n' roll; 'tis, don't, \"Hello,\" she said, (\"quoted\"), [\"x\"], —\"y\", 'single', \"'nested' quote\"\n",
 'Line one  \n"after break"\n"after\nsoft" break\n',
 '![it\'s "x"](a.png "t\'s \\"q\\"") and [l](http://a.b "it\'s") and <http://a.b/it\'s>\n',
 '# It\'s "H" -- 1\n\n| it\'s | "q" |\n|--|--|\n| "a" | \'b\' |\n',
 'Use --help and -- and --- and <-- and --> and a---b and 1--2 and ... and .... and ?... and (c)\n',
 '```\n"keep" -- \'this\' ...\n```\n\n    "indented" -- code\n\n`"inline" -- \'x\'` and <code>"raw" -- y</code> and <kbd>"k"</kbd>\n',
 '"**a**" \'*b*\' "[c](http://x.y)" "`d`" and `e`\'s and "f"`g` and `h`"i"\n',
 'He said, "I\'m 5\'10" tall." And "she said \'hi\'." 3"x5" card; 12" pizza.\n',
 '"a\n\n"b" c" d"\n',
];
for (const c of cases) { const r = renderSafeHtml(new TextEncoder().encode(c), {file:'t.md'} as any); console.log(JSON.stringify(c),'\n  ',r.html.replace(/ data-marxy-[se]="\d+"/g,'').replace(/\n/g,' ')); }
