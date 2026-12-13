// UNS: Save As from a pane onto the path of a file that holds staged changes no pane shows.
import { after, test } from 'node:test';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
after(() => closeHarness());
const files = { '/r/f0.txt': 'zero\n', '/r/f1.txt': 'one\nalpha\n' };
test('save as onto held', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    await bootTwoPanes(page, { files, open: ['/r/f0.txt'], full: true });
    const out = await page.evaluate(async () => {
      const h = window.__marxyHandle;
      const held = await import('/src/left/held.ts');
      const log = {};
      const s = await held.storeToStage(h, '/r/f1.txt');
      await s.apply({ range: { start: 0, end: 3 }, replacement: 'STAGED', label: 'stage' });
      log.heldDirty = s.snapshot().dirty;
      h.shell.saveDialog = async () => '/r/f1.txt';
      const r = await h.save({ as: true });
      await new Promise((x) => setTimeout(x, 400));
      log.result = r;
      log.disk = new TextDecoder().decode(await h.shell.readFile('/r/f1.txt'));
      log.heldAfter = held.heldStores().map((x) => x.snapshot().path + ':' + new TextDecoder().decode(x.snapshot().buffer.bytes).slice(0, 8));
      log.pane = h.panes().focused.path();
      log.notices = [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent);
      return log;
    });
    console.log('RESULT ' + JSON.stringify(out));
  } finally { await browser.close(); }
});
