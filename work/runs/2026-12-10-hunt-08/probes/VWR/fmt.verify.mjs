import * as t from '../../../../../packages/core/src/viewer/tables.ts';
import { shortSize } from '../../../../../packages/core/src/viewer/archive.ts';
for (const n of [1048575, 1048524, 1048523, 1073741823, 1099511627775]) console.log('size', n, '->', shortSize(n));
const show = (v, code) => { const r = t.sheetValue({ v: { k: 'real', v }, x: 0 }, [code]); console.log(JSON.stringify(code).padEnd(34), String(v).padEnd(11), '->', JSON.stringify(r.text), r.applied ? 'applied' : '(unapplied)'); };
const A = '_("$"* #,##0.00_);_("$"* \\(#,##0.00\\);_("$"* "-"??_);_(@_)';
for (const [v, c] of [[987654321,'000\\-00\\-0000'],[123456789,'000\\-00\\-0000'],[5551234567,'(###) ###-####'],[1234567,'#,##0,'],[2500000,'0.0,,"M"'],[0,A],[0,'#,###'],[0,'#.##'],[0,'0.0'],[5,'#,###']]) show(v,c);
