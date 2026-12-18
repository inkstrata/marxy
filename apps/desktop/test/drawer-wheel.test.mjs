// A wheel over the drawer's head, its panel title or its foot (none of them a scroll box) does not scroll the page behind it.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { showPanel, withFrame } from './support/frame.mjs';
import { elapsed } from './support/kit.mjs';
import { launchChromium, noChromium } from '../../../scripts/playwright-webkit.mjs';

// The app's window is Chromium (WebView2), the engine that chains a wheel to the page; Playwright's WebKit does not, so
// this runs on Chromium and skips where none can start.
class NoChromium extends Error {}
async function launch() {
  let browser;
  try { browser = await launchChromium(); } catch (e) { throw noChromium() ? new NoChromium(String(e)) : e; }
  return { newPage: (options) => browser.newPage(options), close: () => browser.close() };
}
const test = (name, fn) => nodeTest(name, { timeout: 120_000 }, async (t) => {
  try { await fn(); } catch (e) { if (e instanceof NoChromium) t.skip(noChromium()); else throw e; }
});
const frame = (opts, fn) => withFrame({ ...opts, launch }, fn);
after(() => closeHarness());

let md = '# Long\n\n';
for (let i = 1; i <= 200; i++) md += `## Heading ${i}\n\nParagraph ${i} with a few words so the page is long enough to scroll.\n\n`;
const DOC = '/r/long.md';

const scrollTop = (page) => page.evaluate(() => Math.round(document.scrollingElement.scrollTop));

for (const sel of ['.marxy-drawer .marxy-l-head', '.marxy-drawer .marxy-l-top', '.marxy-drawer .marxy-l-foot']) {
  test(`a wheel over ${sel} leaves the page where it was`, async () => {
    await frame({ files: { [DOC]: md }, open: [DOC] }, async (page) => {
      await showPanel(page, 'outline');
      assert.ok((await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight)) > 1000, 'the page scrolls');
      await page.evaluate(() => { document.scrollingElement.scrollTop = 0; });
      const spot = await page.evaluate((sel) => {
        const r = document.querySelector(sel)?.getBoundingClientRect();
        return r && r.width > 0 && r.height > 0 ? [r.left + r.width / 2, r.top + r.height / 2] : null;
      }, sel);
      if (!spot) return; // this box is not drawn for the panel: nothing to wheel over
      await page.mouse.move(spot[0], spot[1]);
      await page.mouse.wheel(0, 300);
      await elapsed(page, 400);
      assert.equal(await scrollTop(page), 0, 'the page stays put');
    });
  });
}

test('a wheel over a panel with room scrolls the panel, not the page', async () => {
  await frame({ files: { [DOC]: md }, open: [DOC] }, async (page) => {
    await showPanel(page, 'outline');
    await page.evaluate(() => { document.scrollingElement.scrollTop = 0; document.querySelector('.marxy-drawer .marxy-l-body').scrollTop = 0; });
    assert.ok((await page.evaluate(() => { const b = document.querySelector('.marxy-drawer .marxy-l-body'); return b.scrollHeight - b.clientHeight; })) > 100, 'Outline scrolls');
    const [x, y] = await page.evaluate(() => { const r = document.querySelector('.marxy-drawer .marxy-l-body').getBoundingClientRect(); return [r.left + r.width / 2, r.top + Math.min(r.height / 2, 200)]; });
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 300);
    await page.waitForFunction(() => document.querySelector('.marxy-drawer .marxy-l-body').scrollTop > 0);
    assert.equal(await scrollTop(page), 0, 'the page stays put');
  });
});
