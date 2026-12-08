// Files the system asks to open: one open naming several files opens each, in order, whether it comes
// before the launch has shown its document or after. Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { holdSystemOpens } from './system-opens.ts';

test('one open naming several files opens each of them in order', () => {
  const opened: string[] = [];
  const opens = holdSystemOpens((f) => opened.push(f));
  opens.release();
  opens.take(['/a.md', '/b.md', '/c.md']);
  assert.deepEqual(opened, ['/a.md', '/b.md', '/c.md']);
});

test('opens that come before the launch is shown wait, then open in order', () => {
  const opened: string[] = [];
  const opens = holdSystemOpens((f) => opened.push(f));
  opens.take(['/a.md', '/b.md']);
  opens.take(['/c.md']);
  assert.deepEqual(opened, []);
  opens.release();
  assert.deepEqual(opened, ['/a.md', '/b.md', '/c.md']);
});

test('flags and empty names are skipped', () => {
  const opened: string[] = [];
  const opens = holdSystemOpens((f) => opened.push(f));
  opens.release();
  opens.take(['--flag', '', '/a.md', '-x', '/b.md']);
  assert.deepEqual(opened, ['/a.md', '/b.md']);
});
