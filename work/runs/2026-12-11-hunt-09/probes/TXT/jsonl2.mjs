import { recordRows, indexSome, parseSome, rowHtml, cellValue } from '../../../../../packages/core/src/reading/rows.ts';
const enc = (s) => new TextEncoder().encode(s);
const rows = recordRows(enc('{"o":{"x":1},"arr":[1,2],"nul":null,"t":true,"s":"","n":0,"big":1e999}\n{"o":"s"}\n'));
indexSome(rows); parseSome(rows);
console.log(rowHtml(rows, 0));
for (const c of [0,1,2,3,4,5,6]) console.log(c, JSON.stringify(cellValue(rows, 0, c)));
