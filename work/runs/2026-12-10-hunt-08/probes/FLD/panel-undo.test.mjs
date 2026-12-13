// FLD: single pane, Source holds typed text; the Transforms panel's "..." menu > Undo calls store.undo() with no fold.
import { after, test } from 'node:test';
import { closeHarness } from '../../../../../apps/desktop/test/support/two-pane.mjs';
import { showPanel, withFrame } from '../../../../../apps/desktop/test/support/frame.mjs';
after(() => closeHarness());
const FILES = { '/w/.git/HEAD': 'ref: refs/heads/main\n', '/w/X.md': '# One\n\nalpha\n\n# Two\n\nbeta\n' };
test('transforms undo with typed source', { timeout: 200000 }, async () => {
  await withFrame({ files: FILES, open: ['/w/X.md'] }, async (page) => {
    const errs = []; page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)); });
    await page.evaluate(async () => { const s = window.__marxyHandle.panes().focused.content.store(); const sn = s.snapshot();
      await s.apply({ range: { file: sn.path, start: 7, end: 12 }, replacement: 'ALPHA', label: 'edit', baseVersion: sn.version }); });
    await showPanel(page, 'transforms');
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
    await page.waitForSelector('.cm-content');
    await page.focus('.cm-content');
    await page.keyboard.type('TYPED ');
    const before = await page.evaluate(() => ({ unfolded: window.__marxyHandle.panes().focused.view.sourceHasUnfoldedEdits() }));
    console.log('BEFORE ' + JSON.stringify(before));
    await page.locator('.marxy-drawer button[title^="Undo, and the patch"]').click();
    await page.getByText('Undo the last change to this file').click();
    await page.waitForTimeout(800);
    const out = await page.evaluate(async () => { const h = window.__marxyHandle; const p = h.panes().focused; const store = p.content.store();
      const res = await h.save();
      return { store: new TextDecoder().decode(store.snapshot().buffer.bytes).slice(0, 30), cm: document.querySelector('.cm-content')?.textContent.slice(0, 40),
        unfolded: p.view.sourceHasUnfoldedEdits(), held: p.view.sourceHeldApart(), save: res, notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent) }; });
    console.log('RESULT ' + JSON.stringify(out)); console.log('CONSOLE ' + JSON.stringify(errs));
  });
});
