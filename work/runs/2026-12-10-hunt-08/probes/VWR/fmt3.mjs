import * as t from '../../../../../packages/core/src/viewer/tables.ts';
const r = t.sheetValue({ v: { k: 'date', v: 45000.5, iso: '2023-03-15T12:00:00' }, x: 0 }, ['yyyy\\-mm\\-dd;@']);
console.log(JSON.stringify(r));
console.log(t.sheetCsvValue({ v: { k: 'date', v: 45000.5, iso: '2023-03-15T12:00:00' }, x: 0 }, ['m/d/yy;@']));
