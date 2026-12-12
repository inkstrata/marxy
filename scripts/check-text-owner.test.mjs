// The text-owner check must be able to fail: a new decoder of a file's bytes outside the owners, or a list that has gone stale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { decoderCount, problemsOf, check, OWNERS } from './check-text-owner.mjs';

test('decoders are counted, comments aside', () => {
  assert.equal(decoderCount('const a = new TextDecoder();\nconst b = new TextDecoder("utf-8", { fatal: true });'), 2);
  assert.equal(decoderCount('// new TextDecoder()\n/* new TextDecoder() */'), 0);
});

test('a decoder in a file the list does not name fails; the owner may decode', () => {
  assert.equal(problemsOf({ 'apps/desktop/src/x.ts': 1 }, {}).length, 1);
  assert.equal(problemsOf({ [OWNERS[0]]: 4 }, {}).length, 0);
});

test('a count may not rise, and a count that fell must be lowered in the list', () => {
  assert.equal(problemsOf({ 'a.ts': 2 }, { 'a.ts': 1 }).length, 1);
  assert.equal(problemsOf({ 'a.ts': 1 }, { 'a.ts': 1 }).length, 0);
  assert.equal(problemsOf({ 'a.ts': 0 }, { 'a.ts': 1 }).length, 1);
});

test('the repository passes, and the compare and export panels decode no file themselves', () => {
  assert.deepEqual(check(), []);
  const r = spawnSync(process.execPath, ['scripts/check-text-owner.mjs'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['apps/desktop/src/commands/compare.ts', 'apps/desktop/src/left/panels/export.ts']) {
    assert.equal(decoderCount(readFileSync(f, 'utf8')), 0, f);
  }
});
