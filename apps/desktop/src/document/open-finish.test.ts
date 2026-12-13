// The launch's stored place and a landing asked while the page was opening, node only: which of the two the page ends on.
// The whole app around it (a link followed at once on a launched page) is test/link-during-open.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFinish } from './open-finish.ts';
import type { OpenCtx } from './open-state.ts';

/** A launch's finish over stubs: the view counts the places it was asked to land on, and says whether a link landed first. */
function launch(linkFollowed: boolean) {
  const landed: unknown[] = [];
  const stored = { byteOffset: 120, fraction: 0.25, mode: 'rendered' };
  const view = {
    mode: 'rendered',
    document: () => ({}),
    viewer: () => null,
    typeset: async () => undefined,
    landOn: (at: unknown) => landed.push(at),
    landedSinceOpen: () => linkFollowed,
    deferredWork: () => null,
    showRenderedChrome: () => undefined,
  };
  const c = {
    shell: { mark: async () => undefined },
    view,
    persistence: { ensureLoaded: async () => undefined, storedFor: () => stored },
    index: {},
    config: { startUserTheme: async () => undefined, offerThemeDocument: async () => undefined },
    watches: {},
    kind: { keptInSource: () => false },
    save: { refreshTitle: async () => undefined },
    state: { current: { snapshot: () => ({ path: 'untitled', buffer: { bytes: new Uint8Array(4) } }) }, openedInSource: false, landing: undefined },
  } as unknown as OpenCtx;
  return { landed, stored, finish: createFinish(c), state: c.state };
}

test('the launch lands on its stored place when nothing else was asked', async () => {
  const { landed, stored, finish } = launch(false);
  await finish.finishDocumentOpen('untitled', { firstOpen: true });
  assert.deepEqual(landed, [stored]);
});

test('a landing asked while the page opened (a link followed at once) is not undone by the stored place', async () => {
  const { landed, finish, state } = launch(true);
  await finish.finishDocumentOpen('untitled', { firstOpen: true });
  assert.deepEqual(landed, []);
  assert.equal(state.landing, undefined);
});
