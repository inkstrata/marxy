import * as t from '../../../../../packages/core/src/viewer/tables.ts';
const show = (v, code, k = 'real') => { const r = t.sheetValue({ v: { k, v }, x: 0 }, [code]); console.log(JSON.stringify(code).padEnd(26), String(v).padEnd(14), '->', JSON.stringify(r.text), r.applied ? '' : '(unapplied)'); };
const d = 46000.75; // 2025-12-... 
for (const c of ['m/d/yy', 'mmm d, yyyy', 'h:mm AM/PM', 'mm:ss', 'm', 'mmmm', 'yyyy-mm-dd hh:mm:ss', 'd-mmm', 'mmm-yy', 'dddd', 'h:mm:ss.000', '[$-409]d mmmm yyyy', 'yyyy\\-mm\\-dd', 'h "h" mm', 'hh:mm;@', 'ddd, d mmm', 'mm/dd/yyyy hh:mm AM/PM', 'yy', 'mmmmm']) show(d, c);
for (const [v, c] of [[0.5, 'h:mm'], [0.999999, 'hh:mm:ss'], [0.9999999, 'h:mm'], [45000.99999999, 'yyyy-mm-dd'], [45000.5, 'hh:mm AM/PM'], [0.0, 'h:mm AM/PM'], [0.5, 'h AM/PM'], [-1, 'yyyy-mm-dd'], [2958466, 'yyyy-mm-dd'], [2958466.5, 'yyyy-mm-dd'], [3000000, 'yyyy-mm-dd']]) show(v, c);
for (const [v, c] of [[0.256, '0%'], [1234.5, '#,##0'], [-1234.5, '#,##0;(#,##0)'], [0.5, '0.0%'], [1234567, '0.00E+00'], [1.005, '0.00'], [2.5, '0'], [3.5, '0'], [-0.4, '0'], [0.5, '# ?/?'], [1e21, '0'], [12, '000'], [1234.567, '$#,##0.00'], [-5, '0;-0;zero'], [0, '0;-0;zero']]) show(v, c);
