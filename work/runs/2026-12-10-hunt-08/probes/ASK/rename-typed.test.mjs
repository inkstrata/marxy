// ASK: the open file is renamed outside (clean at the event); the follow reads the new name slowly; the reader types meanwhile.
import { after, test } from 'node:test';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
after(() => closeHarness());
const files = { '/r/X.md': '# Title\n\nsecond line\n' };
test('rename typed', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    await bootTwoPanes(page, { files, open: ['/r/X.md'], full: true });
    const out = await page.evaluate(async () => {
      const h = window.__marxyHandle; const log = {};
      const pane = h.panes().focused; const store = pane.content.store();
      await h.shell.writeFileAtomic('/r/Y.md', new TextEncoder().encode('# Title\n\nsecond line\n'));
      const real = h.shell.readFile.bind(h.shell);
      h.shell.readFile = async (p, ...a) => { if (p === '/r/Y.md') await new Promise((r) => setTimeout(r, 1500)); return real(p, ...a); };
      h.shell.emit([{ kind: 'renamed', path: '/r/X.md', to: '/r/Y.md' }]);
      await new Promise((r) => setTimeout(r, 300));
      log.pathMid = pane.path();
      await store.apply({ range: { start: 0, end: 1 }, replacement: 'TYPED', label: 'typing' });
      log.dirtyAfterEdit = store.snapshot().dirty;
      await new Promise((r) => setTimeout(r, 2500));
      const now = pane.content.store();
      log.path = pane.path(); log.sameStore = now === store;
      log.text = new TextDecoder().decode(now.snapshot().buffer.bytes).slice(0, 20);
      log.dirty = now.snapshot().dirty;
      log.notices = [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent);
      return log;
    });
    console.log('RESULT ' + JSON.stringify(out));
  } finally { await browser.close(); }
});
