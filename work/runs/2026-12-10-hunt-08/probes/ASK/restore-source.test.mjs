// ASK: Versions restore (stageCopy -> store.apply over the whole file) while Source holds typed, unfolded text.
import { after, test } from 'node:test';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
after(() => closeHarness());
const files = { '/r/X.md': '# Title\n\nsecond line\n' };
test('restore over source', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    const errs = []; page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 160)); });
    await bootTwoPanes(page, { files, open: ['/r/X.md'], full: true });
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
    await page.waitForSelector('.cm-content');
    await page.focus('.cm-content');
    await page.keyboard.type('TYPED ');
    const out = await page.evaluate(async () => {
      const h = window.__marxyHandle; const log = {};
      const pane = h.panes().focused; const store = pane.content.store();
      const cm = () => document.querySelector('.cm-content')?.textContent.slice(0, 40);
      log.unfolded = pane.view.sourceHasUnfoldedEdits(); log.storeDirty = store.snapshot().dirty; log.cm0 = cm();
      const copy = new TextEncoder().encode('# Older copy\n');
      const snap = store.snapshot();
      log.applied = await store.apply({ range: { file: snap.path, start: 0, end: snap.buffer.bytes.length }, replacement: copy, label: 'Restore the copy of 10.00', baseVersion: snap.version });
      await new Promise((r) => setTimeout(r, 500));
      log.cm1 = cm(); log.store1 = new TextDecoder().decode(store.snapshot().buffer.bytes);
      log.unfolded1 = pane.view.sourceHasUnfoldedEdits();
      const res = await h.save(); log.save = res;
      log.notices = [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent);
      log.disk = new TextDecoder().decode(await h.shell.readFile('/r/X.md'));
      return log;
    });
    console.log('RESULT ' + JSON.stringify(out)); console.log('CONSOLE ' + JSON.stringify(errs));
  } finally { await browser.close(); }
});
