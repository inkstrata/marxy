import { tableRows, indexSome, rowCells, rowRange, rowAt } from '../../../../../packages/core/src/reading/rows.ts';
const enc = (s) => new TextEncoder().encode(s);
const cases = {
 quotedNL: 'a,b\n1,"x\ny"\n2,z\n',
 quotedCRLF: 'a,b\r\n1,"x\r\ny"\r\n2,z\r\n',
 dq: 'a,b\n1,"he said ""hi"""\n2,"""start"\n3,"end"""\n',
 dqNonAscii: 'a,b\n1,"hé ""hi"""\n',
 emptyQuoted: 'a,b,c\n"","",x\n',
 trailingComma: 'a,b,\n1,2,\n',
 junkAfterQuote: 'a,b\n"ab"cd,2\n',
 unterminated: 'a,b\n1,"x\n2,y\n3,z\n',
 bom: '\ufeffa,b\n1,2\n',
 bomQuoted: '\ufeff"a","b"\n1,2\n',
 blankMid: 'a,b\n1,2\n\n3,4\n',
 spaces: 'a,b\n1,2\n   \n3,4\n',
 lastNoNL: 'a,b\n1,2',
 cr: 'a,b\r1,2\r3,4\r',
 short: 'a,b,c\n1\n1,2,3,4\n',
 quoteMid: 'a,b\nab"c,2\n',
 spaceQuote: 'a,b\n1, "x,y"\n',
};
for (const [k, s] of Object.entries(cases)) {
  const bytes = enc(s);
  const rows = tableRows(bytes, ',');
  if (!rows) { console.log(k, 'null'); continue; }
  indexSome(rows);
  const out = [];
  out.push('cols=' + JSON.stringify(rows.columns.map(c=>c.name)));
  for (let r = 0; r < rows.starts.length; r++) { const c = rowCells(rows, r); const rg = rowRange(rows, r); out.push(JSON.stringify({v:c.values,bad:c.bad}) + ' ' + JSON.stringify(new TextDecoder().decode(bytes.subarray(rg.start, rg.end)))); }
  console.log('--', k, JSON.stringify(s)); console.log(out.join('\n'));
}
