import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { ReadingPosition } from '@marxy/core/src/contracts/position.ts';
import { rereadPanes, type RereadPane } from './reread.ts';

const at = (byteOffset: number): ReadingPosition => ({ path: '/a.md', byteOffset, fraction: 0, mode: 'rendered' });

/** A pane whose reread lands where positions.json says (`stored`), as a real one does, and whose view remembers a restore. */
function pane(own: number, stored: { at: number }): RereadPane & { now: number } {
  const p = {
    now: own,
    path: () => '/a.md',
    content: {
      open: async () => {
        p.now = stored.at;
      },
    },
    view: {
      position: () => at(p.now),
      restore: (place: ReadingPosition) => {
        p.now = place.byteOffset;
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

test('a pane showing another file is left alone', async () => {
  const stored = { at: 1 };
  const a = pane(1, stored);
  const b = { ...pane(5, stored), path: () => '/other.md' };
  await rereadPanes([a, b], a, '/a.md', async () => undefined);
  assert.equal(b.now, 5);
});
