// What keeping typed text would cost: `node work/reports/2026-12-24-drafts/measure.mjs`, from the repository root.
// 1. One key in Source: folding the change into the changes since the last fold (CodeMirror's own compose).
// 2. What the obvious way costs instead: the whole text read out of the editor, as `leaveSourceMode` does.
// 3. One write as the shell makes it: a file beside, flushed, renamed over.
import { createRequire } from 'node:module';
import { closeSync, fsyncSync, mkdtempSync, openSync, renameSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const need = createRequire(new URL('../../../apps/desktop/package.json', import.meta.url));
const { EditorState } = await import(pathToFileURL(need.resolve('@codemirror/state')).href);
const mid = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const ms = (n) => `${n.toFixed(n < 0.1 ? 4 : 2)} ms`;

for (const [name, size] of [['30 KB', 30e3], ['2 MB', 2e6], ['5 MB', 5e6]]) {
  const line = 'The quick brown fox jumps over the lazy dog, and the dog sleeps on.\n';
  let state = EditorState.create({ doc: line.repeat(Math.ceil(size / line.length)) });
  let all = null;
  const compose = [];
  // 2,000 keys in 20 places, as someone who mends a file does.
  for (let i = 0; i < 2000; i++) {
    const at = Math.floor(((i % 20) / 20) * state.doc.length);
    const tr = state.update({ changes: { from: at, insert: 'x' } });
    const t = performance.now();
    all = all === null ? tr.changes : all.compose(tr.changes);
    compose.push(performance.now() - t);
    state = tr.state;
  }
  const whole = [];
  for (let i = 0; i < 9; i++) {
    const t = performance.now();
    new TextEncoder().encode(state.sliceDoc(0, state.doc.length));
    whole.push(performance.now() - t);
  }
  console.log(`${name}: a key's change folded in ${ms(mid(compose))} (worst ${ms(Math.max(...compose))}); the whole text read out ${ms(mid(whole))}`);
}

const dir = mkdtempSync(join(tmpdir(), 'marxy-drafts-'));
for (const [name, size] of [['1 KB', 1e3], ['100 KB', 1e5], ['2 MB', 2e6], ['16 MB', 16e6]]) {
  const bytes = Buffer.alloc(size, 120);
  const times = [];
  for (let i = 0; i < 15; i++) {
    const t = performance.now();
    const fd = openSync(join(dir, 'tmp'), 'w');
    writeSync(fd, bytes);
    fsyncSync(fd);
    closeSync(fd);
    renameSync(join(dir, 'tmp'), join(dir, 'draft-01'));
    times.push(performance.now() - t);
  }
  console.log(`a flushed write of ${name}: ${ms(mid(times))}`);
}
rmSync(dir, { recursive: true });
for (const [name, size] of [['30 KB', 30e3], ['2 MB', 2e6], ['5 MB', 5e6]]) {
  const bytes = new Uint8Array(size).fill(120);
  const times = [];
  for (let i = 0; i < 9; i++) {
    const t = performance.now();
    await crypto.subtle.digest('SHA-256', bytes);
    times.push(performance.now() - t);
  }
  console.log(`SHA-256 of ${name}, off the main thread: ${ms(mid(times))}`);
}
