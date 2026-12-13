// FLD: Source holds typed text (single pane); the Outline panel's row verb `u` calls store.undo() with no fold.
import { after, test } from 'node:test';
import { closeHarness } from '../../../../../apps/desktop/test/support/two-pane.mjs';
import { showPanel, withFrame } from '../../../../../apps/desktop/test/support/frame.mjs';
after(() => closeHarness());
const FILES = { '/w/.git/HEAD': 'ref: refs/heads/main\n', '/w/X.md': '# One\n\nalpha\n\n# Two\n\nbeta\n\n# Three\n\ngamma\n' };
test('outline u with typed source', { timeout: 200000 }, async () => {
  await withFrame({ files: FILES, open: ['/w/X.md'] }, async (page) => {
    const errs = []; page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)); });
    // a history entry made from the page (as any rendered edit would)
    await page.evaluate(async () => { const s = window.__marxyHandle.panes().focused.content.store(); const sn = s.snapshot();
      await s.apply({ range: { file: sn.path, start: 8, end: 13 }, replacement: 'ALPHA', label: 'edit', baseVersion: sn.version }); });
    await showPanel(page, 'outline');
    await page.waitForSelector('.marxy-drawer [data-marxy-left-row]'); console.log('ROWS ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row]')].map((e) => e.dataset.marxyLeftRow))));
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
    await page.waitForSelector('.cm-content');
    await page.focus('.cm-content');
    await page.keyboard.type('TYPED ');
    await page.locator('.marxy-drawer [data-marxy-left-row="h:two"]').click();
    const mid = await page.evaluate(() => ({ active: document.activeElement?.className?.toString().slice(0, 60), unfolded: window.__marxyHandle.panes().focused.view.sourceHasUnfoldedEdits() }));
    console.log('MID ' + JSON.stringify(mid));
    await page.keyboard.press('u');
    await page.waitForTimeout(800);
    const out = await page.evaluate(async () => { const h = window.__marxyHandle; const p = h.panes().focused; const store = p.content.store();
      const res = await h.save();
      return { store: new TextDecoder().decode(store.snapshot().buffer.bytes).slice(0, 30), cm: document.querySelector('.cm-content')?.textContent.slice(0, 40),
        unfolded: p.view.sourceHasUnfoldedEdits(), held: p.view.sourceHeldApart(), save: res, notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent) }; });
    console.log('RESULT ' + JSON.stringify(out)); console.log('CONSOLE ' + JSON.stringify(errs));
  });
});
