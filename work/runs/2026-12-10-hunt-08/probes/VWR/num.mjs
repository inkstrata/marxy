import * as t from '../../../../../packages/core/src/viewer/tables.ts';
for (const v of [0.1+0.2, 1e21, 1e-7, 123456789012345.6, 1234567890123456789, -0, 0.000001234, 5e-324, 1.7976931348623157e308, 100, 1/3, 12345678.9]) console.log(String(v).padEnd(24), JSON.stringify(t.dbCell({k:'real',v}).text), JSON.stringify(t.sheetValue({v:{k:'real',v}},[]).text));
for (const s of ['0x10', '1e3', '', ' ', '-5', '1.5', 'Infinity']) console.log(JSON.stringify(s), t.goToRow(s, 100));
