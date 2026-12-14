// "Has unsaved changes" has one owner (src/unsaved.ts): Source text typed and not yet folded counts the way a
// dirty store does, for the commands that offer the unsaved changes and for Places' dot, and Export copies what
// Source shows. Booted over the memory shell (test/support/two-pane.mjs).
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { bootTwoPanes } from './support/two-pane.mjs';
import { openBrowser, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip }, fn);

async function typedInSource(page) {
  const mod = (await page.evaluate(() => navigator.platform)) === 'MacIntel' ? 'Meta' : 'Control';
  await page.keyboard.press(`${mod}+e`);
  await page.waitForFunction(() => window.__marxyHandle.panes().panes[0].view.mode === 'source');
  await page.evaluate(async () => {
    const { activeSourceEditor } = await import('/src/source/editor.ts');
    const view = activeSourceEditor(window.__marxyHandle.panes().panes[0].parts.source).view;
    view.dispatch({ changes: { from: view.state.doc.length, insert: 'TYPED' } });
  });
}

test('typed Source text is unsaved for the commands, Places and the owner', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    await bootTwoPanes(page, { files: { '/r/A.txt': 'one\ntwo\n' }, open: ['/r/A.txt'] });
    const before = await page.evaluate(async () => {
      const { hasUnsavedAt } = await import('/src/unsaved.ts');
      return hasUnsavedAt(window.__marxyHandle, '/r/A.txt');
    });
    assert.equal(before, false);
    await typedInSource(page);
    const during = await page.evaluate(async () => {
      const h = window.__marxyHandle;
      const { hasUnsavedAt, unsavedPaths } = await import('/src/unsaved.ts');
      const store = h.panes().panes[0].content.store();
      const cmd = h.commands().find((c) => c.id === 'compare.unsaved');
      return {
        storeDirty: store.snapshot().dirty,
        owner: hasUnsavedAt(h, '/r/A.txt'),
        listed: [...unsavedPaths(h)],
        offered: cmd.when({ document: store }),
      };
    });
    assert.equal(during.storeDirty, false, 'the typing is not in the store yet');
    assert.equal(during.owner, true);
    assert.deepEqual(during.listed, ['/r/A.txt']);
    assert.equal(during.offered, true);
  } finally {
    await browser.close();
  }
});
