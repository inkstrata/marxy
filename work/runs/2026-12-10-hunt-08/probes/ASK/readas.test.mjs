// ASK: Read as (reopen with reread) with unsaved edits, and with typing during the reread.
import { after, test } from 'node:test';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
after(() => closeHarness());
const files = { '/r/X.md': '# Title\n\nsecond line\n' };
test('read as', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    await bootTwoPanes(page, { files, open: ['/r/X.md'], full: true });
    const out = await page.evaluate(async () => {
      const h = window.__marxyHandle; const log = {};
      const pane = h.panes().focused; const store = pane.content.store();
      const kindOf = () => document.querySelector('[data-marxy-kind]')?.getAttribute('data-marxy-kind');
      log.kind0 = kindOf();
      // H1: dirty, then Read as text through the command
      await store.apply({ range: { start: 0, end: 1 }, replacement: 'TYPED', label: 'typing' });
      const reg = h.commands(); const cmd = reg.get ? reg.get('kind.show-as.log') : reg.find((c) => c.id === 'kind.show-as.log');
      log.cmd = !!cmd;
      const t0 = performance.now();
      await Promise.race([cmd.run({ closePalette() {} }), new Promise((r) => setTimeout(r, 5000))]);
      await new Promise((r) => setTimeout(r, 800));
      log.kindAfterDirty = kindOf();
      log.notices = [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent);
      log.dirty = store.snapshot().dirty;
      return log;
    });
    console.log('RESULT1 ' + JSON.stringify(out));
    const out2 = await page.evaluate(async () => {
      const h = window.__marxyHandle; const log = {};
      // H2: clean doc, slow reread, type during it
      const store0 = h.panes().focused.content.store();
      await store0.discard?.();
      return log;
    });
  } finally { await browser.close(); }
});
