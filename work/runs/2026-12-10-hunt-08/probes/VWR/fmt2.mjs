import * as t from '../../../../../packages/core/src/viewer/tables.ts';
const show = (v, code) => { const r = t.sheetValue({ v: { k: 'real', v }, x: 0 }, [code]); console.log(JSON.stringify(code).padEnd(26), String(v).padEnd(10), '->', JSON.stringify(r.text), r.applied ? '' : '(unapplied)'); };
for (const c of ['yyyy-mm-dd;@', 'm/d/yy;@', '[$-F800]dddd, mmmm dd, yyyy', 'dd/mm/yyyy;@', 'h:mm:ss;@', 'yyyy-mm-dd;;', '[$-409]m/d/yy h:mm AM/PM;@']) show(45000.5, c);
for (const v of [1.005, 2.675, 0.615, 8.345, 1.255, 0.285]) { show(v, '0.00'); show(v, '0.0%'); show(v*100, '0.0') }
