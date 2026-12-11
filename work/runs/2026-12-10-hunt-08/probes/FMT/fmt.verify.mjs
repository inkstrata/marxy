import { sheetValue } from '../../../../../packages/core/src/viewer/tables.ts';
const show = (tag, cell, code) => { const s = sheetValue(cell, [code]); console.log(tag, JSON.stringify(code), JSON.stringify(cell.v), '=>', JSON.stringify(s.text), 'applied=' + s.applied); };
const real = (tag, n, code) => show(tag, { v: { k: 'real', v: n }, x: 0 }, code);
// FMT-01 (Excel: -$5.00, -(5), -5.00 EUR style: minus leads the one-section format)
real('01', -5, '"$"#,##0.00'); real('01', -1234.5, '"€"0.00'); real('01', -5, '(0)'); real('01', -5, '0 "kg"');
// FMT-02
real('02', 43831.123456, 'hh:mm:ss.00'); real('02', 43831.9999999, 'yyyy-mm-dd hh:mm:ss'); real('02', 0.5/86400+0.00000, 'hh:mm:ss'); real('02', 43831+0.6/86400, 'hh:mm:ss');
// FMT-03: calamine hands a TimeDelta cell over as a date value (calamine-0.38 formats.rs:173, datatype.rs:721)
show('03', { v: { k: 'date', v: 1.5, iso: '1900-01-01T12:00:00' }, x: 0 }, '[h]:mm');
real('03', 1.5, '[h]:mm');
// FMT-04
for (const c of ['"ID-"@', '@" kg"']) show('04', { v: { k: 'text', v: 'abc' }, x: 0 }, c);
// FMT-05
real('05', 0.1+0.2, '0.000000000000000000'); real('05', 1234567890123456789, '0'); real('05', 1234, '0.0E-0'); real('05', 12345, '##0.0E+0'); real('05', 1e21, '0');
