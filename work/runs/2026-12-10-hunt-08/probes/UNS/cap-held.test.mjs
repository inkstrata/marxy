// UNS: a file with staged (held) changes that no pane shows; open 50 more files; is its tab / change still visible?
import { strict as assert } from 'node:assert';
import { after, test } from 'node:test';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
after(() => closeHarness());
const files = {};
for (let i = 0; i < 52; i++) files[`/r/f${i}.txt`] = `file ${i}\nalpha\n`;
test('cap vs held', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    await bootTwoPanes(page, { files, open: ['/r/f0.txt'], full: true });
    const out = await page.evaluate(async () => {
      const h = window.__marxyHandle;
      const held = await import('/src/left/held.ts');
      const log = {};
      const s = await held.storeToStage(h, '/r/f1.txt');
      log.staged = typeof s === 'string' ? s : 'ok';
      await s.apply({ range: { start: 0, end: 4 }, replacement: 'STAGED', label: 'stage' });
      log.dirty = s.snapshot().dirty;
      const row = () => [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => t.getAttribute('data-marxy-tab-path'));
      await new Promise((r) => setTimeout(r, 200));
      log.tabsBefore = row().length;
      log.f1Before = row().includes('/r/f1.txt');
      for (let i = 2; i < 52; i++) await h.panes().openIn('focused', '/r/f' + i + '.txt');
      await new Promise((r) => setTimeout(r, 400));
      log.tabsAfter = row().length;
      log.f1After = row().includes('/r/f1.txt');
      log.heldStill = held.heldStores().map((x) => x.snapshot().path);
      log.unseen = held.unseenHeld(h).map((x) => x.snapshot().path);
      log.notices = [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent);
      log.f1Dirty = s.snapshot().dirty;
      return log;
    });
    console.log(JSON.stringify(out));
  } finally {
    await browser.close();
  }
});
