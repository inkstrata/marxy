import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(() => closeHarness());
const FILES = { '/r/z.md': '# Z\n\nzzz\n' };
for (const n of ['a', 'b', 'c', 'd', 'e']) FILES[`/r/${n}.md`] = `# ${n}\n\nbody ${n}\n`;
const MENU = '.marxy-verb-menu';
const row = (k) => `.marxy-drawer .marxy-l-prow[data-marxy-left-row="${k}"]`;
async function rightClick(page, selector) {
  const box = await page.evaluate(async (s) => {
    const el = document.querySelector(s);
    el.scrollIntoView({ block: 'nearest' });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const r = el.getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 40), y: r.top + r.height / 2 };
  }, selector);
  await page.mouse.click(box.x, box.y, { button: 'right' });
  await page.waitForSelector(MENU);
  return page.evaluate((sel) => document.querySelector(sel + ' .marxy-verb-menu-head')?.textContent, MENU);
}
const runRow = (page, title) => page.locator(`${MENU} [role="menuitem"]`, { has: page.locator('.marxy-verb-menu-title', { hasText: new RegExp(`^${title}$`) }) }).click();
for (const run of [1, 2]) test(`FMN-06 verify #${run}`, async () => {
  await withFrame({ files: FILES, open: ['/r/z.md'] }, async (page) => {
    await page.waitForSelector(row('f:/r/a.md'));
    await page.evaluate(() => document.querySelector('.marxy-drawer').focus());
    for (const n of ['a', 'b', 'c', 'd', 'e']) { await rightClick(page, row(`f:/r/${n}.md`)); await runRow(page, 'Tick'); }
    await page.waitForFunction(() => document.querySelectorAll('.marxy-drawer .marxy-l-row.marxy-l-sel').length === 5);
    const head = await rightClick(page, row('f:/r/c.md'));
    await runRow(page, 'Open all');
    await new Promise((r) => setTimeout(r, 4000));
    const out = await page.evaluate(() => ({ cur: window.__marxyHandle.currentPath(), tabs: [...document.querySelectorAll('.marxy-tab')].map((t) => t.getAttribute('data-marxy-tab-path')) }));
    console.log('FMN06 ' + JSON.stringify({ head, ...out }));
  });
});
