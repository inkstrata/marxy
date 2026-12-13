// ASK: "Discard all unsaved changes" while Source holds typed, unfolded text on top of a dirty store.
import { after, test } from 'node:test';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
after(() => closeHarness());
const files = { '/r/X.md': '# Title\n\nsecond line\n' };
test('discard over source', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
    await bootTwoPanes(page, { files, open: ['/r/X.md'], full: true });
    await page.evaluate(async () => { const s = window.__marxyHandle.panes().focused.content.store(); await s.apply({ range: { start: 0, end: 1 }, replacement: 'X', label: 'edit' }); window.__marxyHandle.panes().focused.view.setMode('source'); });
    await page.waitForSelector('.cm-content');
    await page.focus('.cm-content');
    await page.keyboard.type('TYPED ');
    const out = await page.evaluate(async () => {
      const h = window.__marxyHandle; const log = {};
      const pane = h.panes().focused; const store = pane.content.store();
      const cm = () => document.querySelector('.cm-content')?.textContent.slice(0, 40);
      log.unfolded = pane.view.sourceHasUnfoldedEdits(); log.dirty0 = store.snapshot().dirty; log.cm0 = cm();
      const reg = h.commands(); const cmd = reg.get ? reg.get('changes.discard') : reg.find((c) => c.id === 'changes.discard');
      await cmd.run({ document: store });
      await new Promise((r) => setTimeout(r, 500));
      log.cm1 = cm(); log.store1 = new TextDecoder().decode(store.snapshot().buffer.bytes); log.dirty1 = store.snapshot().dirty;
      log.unfolded1 = pane.view.sourceHasUnfoldedEdits();
      log.save = await h.save();
      log.notices = [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent);
      return log;
    });
    console.log('RESULT ' + JSON.stringify(out)); console.log('CONSOLE ' + JSON.stringify(errs));
  } finally { await browser.close(); }
});
