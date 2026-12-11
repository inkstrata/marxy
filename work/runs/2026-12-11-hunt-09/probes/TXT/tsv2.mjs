import { tableRows, indexSome, rowCells } from '../../../../../packages/core/src/reading/rows.ts';
const enc = (s) => new TextEncoder().encode(s);
for (const [k, s] of [['tsv quoted newline', 'a\tb\n1\t"x\ny"\n2\tz\n'], ['tsv quoted dq', 'a\tb\n1\t"say ""hi"""\n'], ['tsv unq quote end', 'a\tb\n1\t"x\n2\tz\n']]) {
  const rows = tableRows(enc(s), '\t'); indexSome(rows);
  console.log(k, JSON.stringify([...Array(rows.starts.length).keys()].map(r => { const c = rowCells(rows, r); return c.bad ? 'BAD' : c.values; })));
}
