// The text-owner check must be able to fail: a new decoder of a file's bytes outside the owners, or a list that has gone stale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { decoderCount, problemsOf, check, OWNERS, SCANNED } from './check-text-owner.mjs';

test('decoders are counted, comments aside', () => {
  assert.equal(decoderCount('const a = new TextDecoder();\nconst b = new TextDecoder("utf-8", { fatal: true });'), 2);
  assert.equal(decoderCount('// new TextDecoder()\n/* new TextDecoder() */'), 0);
});

test('every way of reaching TextDecoder is counted', () => {
  assert.equal(decoderCount('const d = new globalThis.TextDecoder();'), 1, 'globalThis');
  assert.equal(decoderCount('const D = TextDecoder;\nconst d = new D();'), 1, 'an alias');
  assert.equal(decoderCount('const d = new TextDecoder;'), 1, 'no parentheses');
  assert.equal(decoderCount('const d = new  TextDecoder ();'), 1, 'two spaces');
  assert.equal(decoderCount('const d = new window.TextDecoder("utf-8");'), 1, 'a window');
  assert.equal(decoderCount('const encoder = new TextEncoder();'), 0, 'an encoder is not a decoder');
});

test('the check scans the core as well as the app, and a core file the list does not name fails', () => {
  assert.ok(SCANNED.includes('packages/core/src') && SCANNED.includes('apps/desktop/src'));
  assert.equal(problemsOf({ 'packages/core/src/new.ts': 1 }, {}).length, 1);
  const list = JSON.parse(readFileSync('scripts/allowlists/text-decoders.json', 'utf8')).counts;
  assert.ok(Object.keys(list).some((f) => f.startsWith('packages/core/src/')), 'the core\'s counts are seeded');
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
