import * as t from '../../../../../packages/core/src/viewer/tables.ts';
for (const n of [1, 59, 60, 61, 0]) {
  const r = t.sheetValue({ v: { k: 'real', v: n }, x: 0 }, ['yyyy-mm-dd']);
  console.log(n, r.text);
}
