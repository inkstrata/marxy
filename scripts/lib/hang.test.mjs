// The hang cap and the one retry the aesthetics gate puts around each page it renders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { capWait, closeWithin, Hung, retryOnHang } from './hang.mjs';

const never = () => new Promise(() => {});

test('capWait: a wait that never answers ends as Hung, naming what hung', async () => {
  await assert.rejects(capWait(never(), 20, 'x.md 960px dark'), (e) => e instanceof Hung && /x\.md 960px dark: no answer within 0 s/.test(e.message));
});

test('capWait: an answer in time, or another error, passes through', async () => {
  assert.equal(await capWait(Promise.resolve(7), 1000, 'x'), 7);
  await assert.rejects(capWait(Promise.reject(new Error('boom')), 1000, 'x'), /boom/);
});

test('retryOnHang: a hang is retried from the start, and the retry that answers is the result', async () => {
  const heard = [];
  let n = 0;
  const out = await retryOnHang(async (i) => (++n === 1 ? capWait(never(), 10, 'page') : `answer on try ${i}`), { onHang: (e, i) => heard.push(`${i}: ${e.message}`) });
  assert.equal(out, 'answer on try 2');
  assert.deepEqual(heard, ['1: page: no answer within 0 s']);
});

test('retryOnHang: a second hang is thrown, and any other error is not retried', async () => {
  let n = 0;
  await assert.rejects(retryOnHang(() => (n++, capWait(never(), 5, 'page'))), Hung);
  assert.equal(n, 2);
  n = 0;
  await assert.rejects(retryOnHang(async () => { n++; throw new Error('a real failure'); }), /a real failure/);
  assert.equal(n, 1);
});

test('closeWithin: a close that never answers is given up on', async () => {
  await closeWithin({ close: never }, 10);
  let closed = false;
  await closeWithin({ close: async () => { closed = true; } }, 1000);
  assert.ok(closed);
  await closeWithin({ close: () => { throw new Error('already closed'); } }, 1000);
});

test('the aesthetics gate caps every render and retries a hung one', () => {
  const gate = readFileSync(fileURLToPath(new URL('../gate-aesthetics.mjs', import.meta.url)), 'utf8');
  assert.match(gate, /capWait\(\s*page\.evaluate\(/, 'the render evaluate is capped');
  assert.match(gate, /retryOnHang\(/, 'a pool task that hung is retried');
  assert.doesNotMatch(gate, /await page\.close\(\);/, 'a page is closed within a cap');
  // Every catch in a pool task that turns an error into a failure line lets a hang through to the retry first.
  const catches = gate.match(/catch \(e\) \{\n\s+(?:if \(e instanceof Hung\) throw e;\n\s+)?return \[`/g) ?? [];
  assert.ok(catches.length >= 7, `found ${catches.length} catches`);
  for (const c of catches) assert.match(c, /e instanceof Hung/);
});
