import { runTransform as r } from '../../../../../packages/core/src/transforms/registry.ts';
const j = (x) => JSON.stringify(x);
const show = (id, s, ctx) => console.log(id.padEnd(12), j(s), '\n             ->', j(r(id, s, ctx)));
show('fence', 'a\nb\n'); show('fence', 'a ```x``` b\n```\ninner\n```\n'); show('fence', 'one line'); show('fence', 'a\r\nb\r\n'); show('fence','',{}); show('fence','x\n',{lang:'js'});
show('quote', 'a\n\nb\n'); show('quote', '> a\nb\n'); show('unquote', '> a\n>\n> b\n>> c\n'); show('unquote', '> a\nlazy\n\n>b\n');
show('indent', 'a\n\n  b\n\ta\n'); show('dedent', '    a\n  b\n\tc\n      d\n'); show('dedent', '    a\n\n    b\n');
show('json-string', 'a "q"\n\\   \t\n'); show('json-string', 'a\r\nb\r\n');
show('json-pretty', '{"a":1,"b":[1,2,{"c":null}]}\n'); show('json-pretty', '{"a":1.0,"big":12345678901234567890,"d":1e2}'); show('json-pretty', '[1,2,]'); show('json-min', '{ "a" : [ 1 , 2 ] }\r\n'); show('json-min', '{"a":"x  y"}');
show('json-pretty', '﻿{"a":1}'); show('json-pretty', '{"a":1}\r\n{"b":2}');
show('tsv-to-table', 'a\tb\n1\t2\n'); show('tsv-to-table', 'a,b\n"x,1",2\n'); show('tsv-to-table', 'a|b\tc\n1\t2|3\n'); show('tsv-to-table', 'a,b\n"x\ny",2\n');
show('table-to-csv', '| a | b |\n|---|---|\n| x,1 | "q" |\n'); show('table-to-csv','| a | b \\| c |\n|---|---|\n| 1 | 2 |\n'); show('table-to-json', '| a | b |\n|---|---|\n| 1 | x |\n| 2 |\n');
