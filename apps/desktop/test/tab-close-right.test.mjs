// "Close the tabs to the right" closes the tabs after the one asked, and only those, with Pairs on (the pairing step
// replaces the tab while the menu's open is awaited) and with it off. Playwright WebKit.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withApp } from './support/kit.mjs';
import { rowOf } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const FILES = Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map((n) => [`/r/${n}.md`, `# ${n}\n\nSome words.\n`]));
const tabSelector = (name) => `.marxy-tabbar .marxy-tab:has(.marxy-tab-name:text-is("${name}"))`;
const names = (page) => page.$$eval('.marxy-tabbar .marxy-tab .marxy-tab-name', (els) => els.map((e) => e.textContent));

for (const pairs of [true, false]) {
  test(`Close the tabs to the right keeps the tab and those to its left, Pairs ${pairs ? 'on' : 'off'}`, async () => {
    await withApp({ files: FILES, open: ['/r/A.md', '/r/B.md'], config: `proposals = { pairs = ${pairs} }\n` }, async (page) => {
      // Two panes (A, B); C, D, E open in the left pane after them, so the row is A, C, D, E, B.
      for (const p of ['/r/C.md', '/r/D.md', '/r/E.md']) await page.evaluate((x) => window.__marxyHandle.panes().openIn(0, x), p);
      await page.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[0]));
      const before = await names(page);
      assert.equal(before.length, 5, before.join());
      assert.deepEqual(before, ['A.md', 'C.md', 'D.md', 'E.md', 'B.md'], `the row before (${before.join()})`);
      // Right-click C: D and E close, and the pane that showed E then shows C beside B (the pairing path).
      await page.click(tabSelector('C.md'), { button: 'right' });
      await page.waitForSelector('.marxy-verb-menu');
      await page.click('.marxy-verb-menu [role="menuitem"]:has-text("Close the tabs to the right")');
      await page.waitForFunction(() => document.querySelectorAll('.marxy-tabbar .marxy-tab').length <= 3);
      const after = await names(page);
      assert.deepEqual(after, ['A.md', 'C.md', 'B.md'], `only the tabs right of C close (${after.join()})`);
      assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes.length), 2, 'both panes stay');
      const shown = await page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.path()));
      assert.deepEqual(shown, ['/r/C.md', '/r/B.md'], 'C beside B');
      assert.equal((await rowOf(page, 0)).length, after.length);
    });
  });
}
