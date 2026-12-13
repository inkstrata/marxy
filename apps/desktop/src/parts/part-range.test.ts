import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { notebookCells, wholeRecords, withoutLineEnd } from './part-range.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array, r: { start: number; end: number }): string => new TextDecoder().decode(b.subarray(r.start, r.end));

test('a record with CRLF ends carries no CR, so quoting it adds no empty line', () => {
  const bytes = enc('{"a":1}\r\n{"b":2}\r\n');
  assert.equal(dec(bytes, withoutLineEnd(bytes, { start: 0, end: 9 })), '{"a":1}');
  assert.equal(dec(bytes, withoutLineEnd(bytes, { start: 9, end: 18 })), '{"b":2}');
  assert.equal(dec(bytes, withoutLineEnd(bytes, { start: 9, end: 16 })), '{"b":2}', 'no line end: as it was');
});

test('a block spanning two records is those two records whole, from the start of the first to the end of the second', () => {
  const l1 = '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1"}]}}';
  const l2 = '{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"t1"}]}}';
  const l3 = '{"type":"assistant"}';
  const bytes = enc(`${l1}\n${l2}\n${l3}\n`);
  const torn = { start: l1.indexOf('{"type":"tool_use"'), end: l1.length + 1 + l2.indexOf('}]}}') };
  assert.equal(dec(bytes, wholeRecords(bytes, torn)), `${l1}\n${l2}`);
  const crlf = enc(`${l1}\r\n${l2}\r\n${l3}\r\n`);
  const tornCrlf = { start: 10, end: l1.length + 2 + 20 };
  assert.equal(dec(crlf, wholeRecords(crlf, tornCrlf)), `${l1}\r\n${l2}`);
});

test('a piece inside one record stays as it is', () => {
  const bytes = enc('{"a":"hello"}\n{"b":2}\n');
  assert.deepEqual(wholeRecords(bytes, { start: 6, end: 11 }), { start: 6, end: 11 });
});

test('a notebook cell is its own object, markdown or code, nbformat 4 or 3, whatever the page drew of it', () => {
  const cells = [
    { cell_type: 'markdown', metadata: {}, source: ['# Tides\n', '\n', 'A "}" brace.\n', '- one'] },
    { cell_type: 'code', execution_count: 1, metadata: {}, outputs: [], source: 'x = 1' },
  ];
  const v4 = enc(JSON.stringify({ cells, metadata: {}, nbformat: 4 }, null, 1));
  const got = notebookCells(v4).map((r) => dec(v4, r));
  assert.deepEqual(got.map((t) => JSON.parse(t)), cells);
  assert.ok(got[0]!.startsWith('{') && got[0]!.endsWith('}'));
  const v3 = enc(JSON.stringify({ worksheets: [{ cells: [cells[0]] }, { cells: [cells[1]] }], nbformat: 3 }));
  assert.deepEqual(notebookCells(v3).map((r) => JSON.parse(dec(v3, r))), cells);
});
