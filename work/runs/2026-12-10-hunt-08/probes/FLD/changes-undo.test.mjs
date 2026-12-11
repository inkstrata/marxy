// FLD: the Changes page (other pane) "Undo the last change" while the document's own Source holds typed text.
import { after, test } from 'node:test';
import { closeHarness } from '../../../../../apps/desktop/test/support/two-pane.mjs';
import { withFrame } from '../../../../../apps/desktop/test/support/frame.mjs';
after(() => closeHarness());
const FILES = { '/w/.git/HEAD': 'ref: refs/heads/main\n', '/w/A.md': '# A\n\nthe colour red\n\nsecond\n' };
test('changes page undo with typed source', { timeout: 200000 }, async () => {
  await withFrame({ files: FILES, open: ['/w/A.md'] }, async (page) => {
    const errs = []; page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)); });
    await page.evaluate(async () => { const s = window.__marxyHandle.panes().focused.content.store(); const sn = s.snapshot();
      await s.apply({ range: { file: sn.path, start: 12, end: 18 }, replacement: 'COLOUR', label: 'edit', baseVersion: sn.version }); });
    await page.evaluate(async () => { const { runCommand } = await import('/src/frame/branches/run.ts'); await runCommand(window.__marxyHandle, 'changes.read'); });
    await page.waitForSelector('[data-marxy-changes-act="undo"]');
    console.log('PANES ' + JSON.stringify(await page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.path()))));
    await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.setMode('source'));
    await page.waitForSelector('.cm-content');
    await page.focus('.cm-content');
    await page.keyboard.type('TYPED ');
    await page.locator('[data-marxy-changes-act="undo"]').first().click();
    await page.waitForTimeout(1000);
    const out = await page.evaluate(async () => { const h = window.__marxyHandle; const p = h.panes().panes[0]; const store = p.content.store();
      return { store: new TextDecoder().decode(store.snapshot().buffer.bytes), cm: document.querySelector('.cm-content')?.textContent.slice(0, 40),
        unfolded: p.view.sourceHasUnfoldedEdits(), held: p.view.sourceHeldApart(),
        notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent) }; });
    console.log('RESULT ' + JSON.stringify(out));
    const sv = await page.evaluate(async () => ({ save: await window.__marxyHandle.panes().panes[0].content.save(), disk: new TextDecoder().decode(await window.__marxyHandle.shell.readFile('/w/A.md')) }));
    console.log('SAVE ' + JSON.stringify(sv)); console.log('CONSOLE ' + JSON.stringify(errs));
  });
});
