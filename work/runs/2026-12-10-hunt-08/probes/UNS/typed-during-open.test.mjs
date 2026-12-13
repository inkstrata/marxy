// UNS: X is clean when B's open is asked; B reads slowly; the reader types in X meanwhile. Does B land over X's edits unasked?
import { after, test } from 'node:test';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
after(() => closeHarness());
const files = { '/r/X.txt': 'x line\nsecond\n', '/r/B.txt': 'bravo\n' };
test('typed during a slow open', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    await bootTwoPanes(page, { files, open: ['/r/X.txt'], full: true });
    const out = await page.evaluate(async () => {
      const h = window.__marxyHandle;
      const log = {};
      const real = h.shell.readFile.bind(h.shell);
      h.shell.readFile = async (p, ...a) => { if (p === '/r/B.txt') await new Promise((r) => setTimeout(r, 1500)); return real(p, ...a); };
      const pane = h.panes().focused;
      const store = pane.content.store();
      const opening = h.panes().openIn('focused', '/r/B.txt');
      await new Promise((r) => setTimeout(r, 300));
      log.xBeforeEdit = pane.path();
      await store.apply({ range: { start: 0, end: 1 }, replacement: 'TYPED', label: 'typing' });
      log.dirtyAfterEdit = store.snapshot().dirty;
      await opening;
      await new Promise((r) => setTimeout(r, 500));
      log.paneNow = pane.path();
      log.storeClosed = (() => { try { return store.snapshot().dirty + ':' + new TextDecoder().decode(store.snapshot().buffer.bytes).slice(0, 12); } catch (e) { return 'err ' + e.message; } })();
      log.notices = [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent);
      log.tabs = [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => t.getAttribute('data-marxy-tab-path') + (t.querySelector('[data-marxy-dirty]') ? '*' : ''));
      return log;
    });
    console.log('RESULT ' + JSON.stringify(out));
  } finally { await browser.close(); }
});
