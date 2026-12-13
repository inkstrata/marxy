// FLD: two panes, two files; the left pane's Source holds typed text; Search panel's Stage touches that file without folding it.
import { after, test } from 'node:test';
import { closeHarness } from '../../../../../apps/desktop/test/support/two-pane.mjs';
import { withFrame } from '../../../../../apps/desktop/test/support/frame.mjs';
after(() => closeHarness());
const FILES = { '/w/.git/HEAD': 'ref: refs/heads/main\n', '/w/A.md': '# A\n\nthe colour red\n', '/w/B.md': '# B\n\nthe colour blue\n' };
test('search stage with typed source in the other file', { timeout: 200000 }, async () => {
  await withFrame({ files: FILES, open: ['/w/A.md', '/w/B.md'] }, async (page) => {
    const errs = []; page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)); });
    await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.setMode('source'));
    await page.waitForSelector('.cm-content');
    await page.focus('.cm-content');
    await page.keyboard.type('TYPED ');
    // click the right pane's page
    const pt = await page.evaluate(() => { const r = window.__marxyHandle.panes().panes[1].article.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 60 }; });
    await page.mouse.click(pt.x, pt.y);
    await page.evaluate(() => window.__marxyHandle.frame().left.show('search', { q: 'colour', scope: 'grep' }));
    await page.waitForFunction(() => /\d+ match/.test(document.querySelector('.marxy-drawer')?.textContent ?? ''));
    const inp = page.locator('.marxy-drawer input').nth(1);
    console.log('INPUTS ' + await page.locator('.marxy-drawer input').count());
    await inp.fill('color');
    const stage = page.locator('.marxy-drawer button', { hasText: /^Stage \d/ });
    await stage.waitFor();
    const st0 = await page.evaluate(() => ({ focused: window.__marxyHandle.panes().focused.slot, unfolded0: window.__marxyHandle.panes().panes[0].view.sourceHasUnfoldedEdits() }));
    console.log('BEFORE ' + JSON.stringify(st0));
    await stage.click();
    await page.waitForTimeout(1000);
    const out = await page.evaluate(async () => { const h = window.__marxyHandle; const p = h.panes().panes[0]; const store = p.content.store();
      return { store: new TextDecoder().decode(store.snapshot().buffer.bytes), cm: document.querySelector('.cm-content')?.textContent.slice(0, 40),
        unfolded: p.view.sourceHasUnfoldedEdits(), held: p.view.sourceHeldApart(),
        notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent) }; });
    console.log('RESULT ' + JSON.stringify(out));
    await page.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[0]));
    const sv = await page.evaluate(async () => ({ save: await window.__marxyHandle.panes().panes[0].content.save(), notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent), disk: new TextDecoder().decode(await window.__marxyHandle.shell.readFile('/w/A.md')) }));
    console.log('SAVE ' + JSON.stringify(sv)); console.log('CONSOLE ' + JSON.stringify(errs));
  });
});
