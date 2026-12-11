// FLD: left pane Source has typed text (unfolded); click a task checkbox in the right (rendered) pane of the same file.
import { after, test } from 'node:test';
import { openBrowser } from '../../../../../apps/desktop/test/support/kit.mjs';
import { bootTwoPanes, closeHarness } from '../../../../../apps/desktop/test/support/two-pane.mjs';
after(() => closeHarness());
const files = { '/r/X.md': '# Title\n\n- [ ] one\n- [ ] two\n\nlast line\n' };
test('task click while other pane has typed source', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    const errs = []; page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)); });
    await bootTwoPanes(page, { files, open: ['/r/X.md', '/r/X.md'], full: true });
    await page.evaluate(() => { const h = window.__marxyHandle; h.panes().panes[0].view.setMode('source'); });
    await page.waitForSelector('.cm-content');
    await page.focus('.cm-content');
    if (!process.env.NOTYPE) await page.keyboard.type('TYPED ');
    const box = await page.evaluate(() => {
      const h = window.__marxyHandle; const art = h.panes().panes[1].article;
      const li = art.querySelector('li input') ?? art.querySelector('li'); const r = li.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, n: art.querySelectorAll('li').length };
    });
    console.log('BOX ' + JSON.stringify(box));
    await page.mouse.click(box.x, box.y);
    await page.waitForTimeout(800);
    const out = await page.evaluate(async () => {
      const h = window.__marxyHandle; const ps = h.panes().panes; const store = ps[0].content.store();
      const t = new TextDecoder().decode(store.snapshot().buffer.bytes);
      return { store: t, dirty: store.snapshot().dirty, unfolded0: ps[0].view.sourceHasUnfoldedEdits(), held0: ps[0].view.sourceHeldApart(),
        cm: document.querySelector('.cm-content')?.textContent.slice(0, 50), focused: h.panes().focused.slot,
        notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent) };
    });
    console.log('RESULT ' + JSON.stringify(out)); console.log('CONSOLE ' + JSON.stringify(errs));
  } finally { await browser.close(); }
});
