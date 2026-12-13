import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
import { recordRows, indexSome, parseSome, rowCells } from '../../../../../packages/core/src/reading/rows.ts';
const enc = (s) => new TextEncoder().encode(s);
const cases = {
 proto: '{"__proto__":1,"constructor":2,"toString":3}\n{"__proto__":4,"a":5}\n',
 dupkey: '{"a":1,"a":2}\n{"a":3}\n',
 crlf: '{"a":1,"b":"x"}\r\n{"a":2,"b":"y"}\r\n',
 cronly: '{"a":1}\r{"a":2}\r',
 nested: '{"a":{"x":1},"b":[1,2],"c":null,"d":true,"e":1.50,"f":12345678901234567890}\n{"a":"s"}\n',
 html: '{"a":"<b>&</b>"}\n{"a":"\\u003cx\\u003e"}\n',
 bom: '\ufeff{"a":1}\n{"a":2}\n',
 nonobj: '{"a":1}\n[1,2]\n"str"\n{"a":3}\n',
 empty: '{}\n{}\n',
 blank: '{"a":1}\n\n   \n{"a":2}\n',
 unicode: '{"naïve":"héllo 😀"}\n{"naïve":"x"}\n',
};
for (const [k, s] of Object.entries(cases)) {
  const rows = recordRows(enc(s)); indexSome(rows); parseSome(rows);
  const out = [];
  for (let r = 0; r < rows.starts.length; r++) { const c = rowCells(rows, r); out.push(c.bad ? 'BAD' : JSON.stringify(c.values)); }
  console.log(k.padEnd(8), 'cols', JSON.stringify(rows.columns.map(c => c.name)), 'rows', out.join(' '));
}
const r = readingOf('/r/x.jsonl', enc('{"a":1}\r{"a":2}\r'));
console.log('cronly reading', r?.id);
