// A run of opens (Places' Open all) against an open the reader asks for meanwhile, node only: the open path itself over
// a stand-in page, with the reader's file asked for at each moment of the run. The same with the whole app around it is
// test/context-menus-files.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPane as pane } from '../../test/support/open-path.ts';
import type { OpenPath } from './open.ts';
import { openRun } from './open-run.ts';

const FILES = ['/r/b.md', '/r/c.md', '/r/a.md'];

/** The run as Open all makes it: one open awaited before the next; `between` runs once the first has ended. */
async function openAll(path: OpenPath, between?: () => void): Promise<void> {
  const run = openRun();
  for (const file of FILES) {
    await path.open(file, { run });
    if (run.stopped) return;
    if (file === FILES[0]) between?.();
  }
}

test('a run with nothing asked meanwhile opens every file, in its order', async () => {
  const { path, shown } = pane(() => undefined);
  await openAll(path);
  assert.deepEqual(shown, FILES);
});

for (const moment of ['markOpened', 'readFile', 'show', 'typeset', 'startUserTheme', 'watch', 'setTitle'] as const) {
  test(`a file the reader asks for in a run's open, at its ${moment}, opens and stays: the run asks for nothing more`, async () => {
    let asked: Promise<void> | null = null;
    const { path, shown } = pane((now, file) => {
      if (now === moment && file === '/r/b.md') asked ??= path.open('/r/y.md');
    });
    await openAll(path);
    assert.ok(asked, `${moment} was never reached`);
    await asked;
    assert.equal(path.currentPath(), '/r/y.md');
    assert.deepEqual(shown.filter((file) => file !== '/r/b.md'), ['/r/y.md']);
  });
}

test("a file the reader asks for between two of a run's opens opens and stays", async () => {
  let asked: Promise<void> | null = null;
  const { path, shown } = pane(() => undefined);
  await openAll(path, () => void (asked = path.open('/r/y.md')));
  await asked;
  assert.deepEqual(shown, ['/r/b.md', '/r/y.md']);
});

test("a file the reader asks for while a run's open still waits its turn opens and stays", async () => {
  const { path, shown } = pane(() => undefined);
  const before = path.open('/r/z.md');
  const all = openAll(path);
  const asked = path.open('/r/y.md');
  await Promise.all([before, all, asked]);
  assert.equal(shown.at(-1), '/r/y.md');
  assert.ok(!shown.some((file) => FILES.includes(file)), shown.join(' '));
});

test('a page put in place of the one in front (a pane closed over the other) stops the run as an open does', async () => {
  let asked: Promise<void> | null = null;
  const { path, shown } = pane(() => undefined);
  await openAll(path, () => void (asked = path.replace('/r/y.md')));
  await asked;
  assert.deepEqual(shown, ['/r/b.md', '/r/y.md']);
});

test('a run that comes to another pane stops there', async () => {
  const left = pane(() => undefined);
  const right = pane(() => undefined);
  const run = openRun();
  await left.path.open('/r/b.md', { run });
  await right.path.open('/r/c.md', { run });
  assert.equal(run.stopped, true);
  assert.deepEqual(right.shown, []);
});
