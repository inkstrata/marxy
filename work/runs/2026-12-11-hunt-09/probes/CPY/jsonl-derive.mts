import { deriveTable } from '../../../../../packages/core/src/data/delimited.ts';
import { jsonLines } from '../../../../../apps/desktop/src/export/model.ts';
const enc = new TextEncoder();
for (const [name, text] of [['dup', 'id,name,name\n1,Ann,Bob\n'], ['emptyhdr', 'id,,\n1,a,b\n'], ['ragged', 'a,b\n1,2,3,4\n5\n']] as const) {
  const t = deriveTable(enc.encode(text), '/x.csv');
  const rows = t.children.filter((r: any) => r.type === 'row').map((r: any) => r.children.map((c: any) => c.value));
  console.log(name, JSON.stringify(rows), '=>', JSON.stringify(jsonLines(rows)));
}
