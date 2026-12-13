import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { ReadingPosition } from '@marxy/core/src/contracts/position.ts';
import { rereadPanes, type RereadPane } from './reread.ts';

const at = (byteOffset: number): ReadingPosition => ({ path: '/a.md', byteOffset, fraction: 0, mode: 'rendered' });

type Fake = RereadPane & { now: number; shown: string | null };

/** A pane whose reread lands where positions.json says (`stored`), as a real one does, and whose view remembers a restore. */
function pane(own: number, stored: { at: number }, mode: 'rendered' | 'source' = 'rendered'): Fake {
  const p: Fake = {
    now: own,
    shown: '/a.md',
    path: () => p.shown,
    content: {
      open: async () => {
        p.now = stored.at;
      },
    },
    view: {
      mode,
      position: () => at(p.now),
      restore: (place) => {
        p.now = place.byteOffset;
      },
      showSource: async (byte) => {
        p.now = byte;
      },
    },
  };
  return p;
}

test('a reread keeps each pane at its own place, not the focused pane\'s', async () => {
  const stored = { at: 3000 };
  const a = pane(1000, stored);
  const b = pane(9000, stored);
  await rereadPanes([a, b], a, '/a.md', async () => {
    a.now = stored.at;
  });
  assert.equal(a.now, 1000);
  assert.equal(b.now, 9000);
});

test('panes in Source go back through the editor', async () => {
  const stored = { at: 3000 };
  const a = pane(1000, stored, 'source');
  const b = pane(9000, stored, 'source');
  const viaEditor: number[] = [];
  for (const p of [a, b]) {
    p.view.restore = () => assert.fail('a Source pane is not restored as a page');
    const show = p.view.showSource;
    p.view.showSource = async (byte) => {
      viaEditor.push(byte);
      await show(byte);
    };
  }
  await rereadPanes([a, b], a, '/a.md', async () => {
    a.now = stored.at;
  });
  assert.deepEqual(viaEditor, [1000, 9000]);
  assert.equal(a.now, 1000);
  assert.equal(b.now, 9000);
});

test('a pane showing another file is left alone', async () => {
  const stored = { at: 1 };
  const a = pane(1, stored);
  const b = pane(5, stored);
  b.shown = '/other.md';
  await rereadPanes([a, b], a, '/a.md', async () => undefined);
  assert.equal(b.now, 5);
});

test('a pane that shows the file only after the focused open is not read again', async () => {
  const stored = { at: 3000 };
  const a = pane(1000, stored);
  const b = pane(9000, stored);
  b.shown = '/other.md';
  let opened = 0;
  b.content.open = async () => {
    opened += 1;
  };
  await rereadPanes([a, b], a, '/a.md', async () => {
    b.shown = '/a.md';
  });
  assert.equal(opened, 0, 'it was not showing the file when the reread began');
});

test('a pane that changes file during the focused open is not read again or restored', async () => {
  const stored = { at: 3000 };
  const a = pane(1000, stored);
  const b = pane(9000, stored);
  await rereadPanes([a, b], a, '/a.md', async () => {
    b.shown = '/other.md';
  });
  assert.equal(b.now, 9000, 'its own open did not run (it would have moved it to the stored place)');
});

test('the focused pane given up for another file during its open is not put back', async () => {
  const stored = { at: 3000 };
  const a = pane(1000, stored);
  await rereadPanes([a], a, '/a.md', async () => {
    a.shown = '/other.md';
    a.now = 42;
  });
  assert.equal(a.now, 42);
});

test('the other pane given up for another file during its own open is not put back', async () => {
  const stored = { at: 3000 };
  const a = pane(1000, stored);
  const b = pane(9000, stored);
  b.content.open = async () => {
    b.shown = '/other.md';
    b.now = 42;
  };
  await rereadPanes([a, b], a, '/a.md', async () => undefined);
  assert.equal(b.now, 42);
});
