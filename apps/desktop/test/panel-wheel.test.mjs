// A wheel over a rail panel, or over the rail, does not scroll the page behind it: a panel with nothing to scroll
// and one at its end both keep the gesture.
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
const centre = (page, sel) => page.evaluate((sel) => {
  const r = document.querySelector(sel).getBoundingClientRect();
  return [r.left + r.width / 2, r.top + Math.min(r.height / 2, 200)];
}, sel);
const room = (page) => page.evaluate(() => { const b = document.querySelector('.marxy-drawer .marxy-l-body'); return b.scrollHeight - b.clientHeight; });

test('a wheel over a panel with nothing to scroll leaves the page where it was', async () => {
  await frame({ files: { [DOC]: md }, open: [DOC] }, async (page) => {
    assert.ok((await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight)) > 1000, 'the page scrolls');
    await showPanel(page, 'metadata');
    assert.ok((await room(page)) <= 0, 'Metadata has nothing to scroll');
    await page.evaluate(() => { document.scrollingElement.scrollTop = 0; });
    const [x, y] = await centre(page, '.marxy-drawer .marxy-l-body');
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 300);
    await elapsed(page, 400);
    assert.equal(await scrollTop(page), 0, 'the page stays put');
  });
});

test('a wheel over a panel at its end leaves the page where it was', async () => {
  await frame({ files: { [DOC]: md }, open: [DOC] }, async (page) => {
    await showPanel(page, 'outline');
    assert.ok((await room(page)) > 100, 'Outline scrolls');
    await page.evaluate(() => { document.scrollingElement.scrollTop = 0; const b = document.querySelector('.marxy-drawer .marxy-l-body'); b.scrollTop = b.scrollHeight; });
    await elapsed(page, 600);
    const [x, y] = await centre(page, '.marxy-drawer .marxy-l-body');
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 300);
    await elapsed(page, 400);
    assert.equal(await scrollTop(page), 0, 'the page stays put');
  });
});

test('a wheel over the rail leaves the page where it was', async () => {
  await frame({ files: { [DOC]: md }, open: [DOC] }, async (page) => {
    await page.evaluate(() => { document.scrollingElement.scrollTop = 0; });
    const [x, y] = await centre(page, '.marxy-rail');
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 300);
    await elapsed(page, 400);
    assert.equal(await scrollTop(page), 0, 'the page stays put');
  });
});
