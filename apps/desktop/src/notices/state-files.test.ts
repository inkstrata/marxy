// A state file set aside, and a write the folder refuses, reach the reader as a notice in the app, once; a write still
// refused at close is kept for the next launch.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { resetStateReports, setAsideAndRestart, setStateReporter, writeStateFile, type StateWriteIo } from '@marxy/core/src/position/state-file.ts';
import { markStateClosing, sayPendingStateProblems, sayStateProblemsInApp } from './state-files.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const store = new Map<string, string>();
const g = globalThis as { localStorage?: unknown };
const had = g.localStorage;
let shown: { kind: string; text: string }[] = [];
let off: (() => void) | null = null;

beforeEach(() => {
  store.clear();
  shown = [];
  resetStateReports();
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  sayStateProblemsInApp((n) => void shown.push({ kind: n.kind, text: n.text }));
  off = null;
});
afterEach(() => {
  g.localStorage = had;
  setStateReporter((t) => console.warn(`marxy: ${t}`));
  off?.();
});

const refusing: StateWriteIo = {
  writeFileAtomic: async () => {
    throw Object.assign(new Error('Access is denied'), { code: 'EACCES' });
  },
};

test('a set-aside file is said in the app', async () => {
  const io: StateWriteIo = { writeFileAtomic: async () => {} };
  await setAsideAndRestart(io, '/data/notes.json', enc('{{'), null, 'notes.json');
  assert.equal(shown.length, 1);
  assert.equal(shown[0]!.kind, 'error');
  assert.match(shown[0]!.text, /^notes\.json could not be read: the old file was kept beside it as notes\.json\.bad-\d+$/);
});

test('a refused write is said once, not on every retry, and again after one lands', async () => {
  for (let i = 0; i < 4; i++) assert.equal(await writeStateFile(refusing, '/data/a.json', enc('x'), 'a.json'), false);
  assert.equal(shown.length, 1);
  assert.match(shown[0]!.text, /a\.json could not be saved/);
  await writeStateFile({ writeFileAtomic: async () => {} }, '/data/a.json', enc('x'), 'a.json');
  await writeStateFile(refusing, '/data/a.json', enc('x'), 'a.json');
  assert.equal(shown.length, 2);
});

test('a write still refused at close is said, kept, and said once more at the next launch', async () => {
  markStateClosing();
  await writeStateFile(refusing, '/data/a.json', enc('x'), 'a.json');
  await writeStateFile(refusing, '/data/a.json', enc('x'), 'a.json');
  assert.equal(shown.length, 1, 'said as the window goes');
  const next: string[] = [];
  sayPendingStateProblems((n) => void next.push(n.text));
  assert.equal(next.length, 1);
  assert.match(next[0]!, /^When the window last closed: a\.json could not be saved/);
  sayPendingStateProblems((n) => void next.push(n.text));
  assert.equal(next.length, 1, 'and only once');
});

test('a problem before close is not kept for the next launch', async () => {
  await writeStateFile(refusing, '/data/a.json', enc('x'), 'a.json');
  const next: string[] = [];
  sayPendingStateProblems((n) => void next.push(n.text));
  assert.deepEqual(next, []);
});

test('a stored value that is not a list is cleared, not read again', () => {
  store.set('marxy:state-problems-at-close', '{not json');
  const next: string[] = [];
  sayPendingStateProblems((n) => void next.push(n.text));
  assert.deepEqual(next, []);
  assert.equal(store.has('marxy:state-problems-at-close'), false);
});
