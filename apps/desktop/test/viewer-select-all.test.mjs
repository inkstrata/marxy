// Select all on a viewer's page (a database here) selects that pane's page and nothing of the rail: the Places panel's
// text is not in the selection, so Copy does not carry it. The browser's own Select all takes the whole window.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const DB = '/r/data/gauges.sqlite';
const FILES = {
  '/r/README.md': '# Here\n',
  [DB]: readFileSync(join(fileURLToPath(new URL('../../../', import.meta.url)), 'fixtures', 'demo', 'data', 'gauges.sqlite')),
};

test('Select all on a database page holds the page and not the rail', async () => {
  await withFrame({ files: FILES, open: [DB] }, async (page) => {
    await page.waitForSelector('.marxy-tbl-grid tbody tr');
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    const mod = (await page.evaluate(() => navigator.platform)) === 'MacIntel' ? 'Meta' : 'Control';
    await page.keyboard.press(`${mod}+a`);
    const held = await page.evaluate(() => {
      const sel = window.getSelection();
      const mount = window.__marxyHandle.panes().focused.host.querySelector('.marxy-viewer-mount');
      const range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
      return {
        inside: range !== null && mount.contains(range.commonAncestorContainer),
        text: sel.toString(),
        railText: [...document.querySelectorAll('.marxy-panel, .marxy-drawer')].map((el) => el.textContent.trim()).filter((t) => t.length > 3),
      };
    });
    assert.ok(held.inside, 'the selection lies inside the pane\'s page');
    assert.ok(held.text.trim().length > 0, 'the page has text selected');
    for (const rail of held.railText) assert.ok(!held.text.includes(rail), 'no rail text in the selection');
  });
});
