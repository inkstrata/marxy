// Where a run in a table's cell may break: the pieces, on strings (the marks on a page are in test/report-page.test.mjs).
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { piecesOf } from './findings.ts';

const whole = (run: string, inCode = false): void => assert.deepEqual(piecesOf(run, inCode), [run], run);
const left = (run: string, inCode = false): void => assert.equal(piecesOf(run, inCode), null, run);

test('an id, a date, a range and a name with a digit, a dot or an underscore are one piece', () => {
  for (const run of ['MT-02', 'REL-WIN-12b', '(OUT-01),', '2026-11-26', '221-229', '221\u2013229', 'wide-tables.ts', 'node_modules-x', '24/12/2026']) whole(run);
});

test('words joined by a hyphen break as they did, a full stop after them or not', () => {
  for (const run of ['read-only', 'read-only.', 'CI-only', 'src-tauri', '--', 'plain']) left(run);
});

test('in code any hyphen is enough', () => {
  for (const run of ['src-tauri', '--no-install', 'open-with']) whole(run, true);
  left('plain', true);
});

test('a path breaks after a slash and nowhere else, never after the one it opens with', () => {
  assert.deepEqual(piecesOf('apps/desktop/src-tauri/lib.rs', false), ['apps/', 'desktop/', 'src-tauri/', 'lib.rs']);
  assert.deepEqual(piecesOf('/Users/ada/', true), ['/Users/', 'ada/']);
  assert.deepEqual(piecesOf('https://a.example/b-1', false), ['https://', 'a.example/', 'b-1']);
});

test('a run with a piece too long for a cell, or too long for a name, is left to the engine', () => {
  left(`src/${'a'.repeat(40)}.ts`);
  left(`a-1${'b'.repeat(40)}`);
  left('a/'.repeat(400));
});
