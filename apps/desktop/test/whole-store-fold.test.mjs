// One file in two panes, Source text typed in one and an action that replaces the whole document run from the
// other: the typed text is folded into the store first, nothing is lost, and no pane keeps text held apart from the
// result. Booted on the shipped skeleton over the memory shell (test/support/two-pane.mjs).
import { after } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { assert, editorText, focusPane, storeText, test, toSource, typeAtLineEnd, untilSettled, withPanes } from './support/split-same.mjs';

after(() => closeHarness());

async function splitSame(page) {
  await page.evaluate(async () => {
    const { buildAppContext } = await import('/src/selection/bind.ts');
    const handle = window.__marxyHandle;
    await handle.commands().find((c) => c.id === 'view.split-same').run(buildAppContext(handle));
  });
  await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2 && window.__marxyHandle.panes().panes[1].path() !== null);
}

const unfolded = (page, slot) => page.evaluate((s) => window.__marxyHandle.panes().panes[s].view.sourceHasUnfoldedEdits(), slot);

test('undo run from the other pane folds the text typed in Source first, and takes it out of both', async () => {
  await withPanes(['/r/A.md'], async (page) => {
    await splitSame(page);
    await toSource(page, 0);
    const original = await storeText(page, 0);
    await typeAtLineEnd(page, 0, 1, 'Qz');
    await focusPane(page, 1);
    await page.evaluate(() => window.__marxyHandle.dispatch({ type: 'undo' }));
    await untilSettled(page);
    assert.equal(await storeText(page, 1), original, 'the typed text is undone, with nothing else lost');
    assert.equal(await editorText(page, 0), original, 'the pane it was typed in shows the result');
    assert.equal(await unfolded(page, 0), false);
    assert.equal(await unfolded(page, 1), false);
  });
});

test('a restored copy run from the other pane lands over the text typed in Source, and Save has nothing held apart', async () => {
  await withPanes(['/r/A.md'], async (page) => {
    await splitSame(page);
    await toSource(page, 0);
    await typeAtLineEnd(page, 0, 1, 'Qz');
    await focusPane(page, 1);
    const outcome = await page.evaluate(async () => {
      const { restoreCopy } = await import('/src/versions/restore.ts');
      const handle = window.__marxyHandle;
      const store = handle.panes().panes[1].view.store();
      return restoreCopy(store, new TextEncoder().encode('# Restored\n'), Date.now(), handle.shell);
    });
    assert.equal(outcome, 'staged');
    await untilSettled(page);
    assert.equal(await storeText(page, 0), '# Restored\n');
    assert.equal(await editorText(page, 0), '# Restored\n');
    assert.equal(await unfolded(page, 0), false, 'nothing typed is held apart from the restored bytes');
    // The typed text was a step of its own: undo brings it back rather than losing it.
    await page.evaluate(() => window.__marxyHandle.dispatch({ type: 'undo' }));
    await untilSettled(page);
    assert.ok((await storeText(page, 0)).startsWith('# AlphaQz\n'));
  });
});
