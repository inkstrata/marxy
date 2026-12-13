import { deriveTable } from '../../../../../packages/core/src/data/delimited.ts';
import { jsonLines } from '../../../../../apps/desktop/src/export/model.ts';
const enc = new TextEncoder();
for (const [name, text] of [['dup', 'k,v,k\n1,2,3\n'], ['empty2', 'a,,\n1,2,3\n'], ['wide', 'a\n1,2,3\n'], ['tsv', 'a\tb\n1\t2\t3\n']] as const) {
  const t = deriveTable(enc.encode(text), name === 'tsv' ? '/x.tsv' : '/x.csv');
  const rows = t.children.filter((r: any) => r.type === 'row').map((r: any) => r.children.map((c: any) => c.value));
  console.log(name, JSON.stringify(rows), '=>', JSON.stringify(jsonLines(rows)));
}
console.log(Object.keys(await import('../../../../../packages/core/src/operations/copy-table.ts')));
