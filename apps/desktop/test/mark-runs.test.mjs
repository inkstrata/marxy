// A file of one mark over and over, as a damaged table or a file someone sent may be, opens and is worked in like any
// other of its size: the page shows its text, Source takes typing, and Read shows what was typed. Each `]` used to walk
// back over the whole paragraph, so 50 KB of them held the window for a minute at each of these steps.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { holdBudget, skip, timed, until, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

// All of it takes about 3 s here, and as long for ordinary text; the limit is where the walk back would be.
const LIMIT_MS = 20_000;
const FILES = {
  '/r/home.md': '# Home\n\nStart here.\n',
  '/r/brackets.md': `${'] '.repeat(25_000)}\n\nThe end.\n`,
};

test('50 KB of ] opens, takes typing in Source and is read again, in the time of ordinary text', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    const [, ms] = await timed('50 KB of ]', async () => {
      await page.evaluate(() => window.__marxyHandle.open('/r/brackets.md'));
      await app.contentComplete();
      const shown = await page.evaluate(() => document.querySelector('#doc').textContent);
      assert.equal(shown.match(/\]/g).length, 25_000, 'every bracket is on the page');
      assert.match(shown, /The end\./);
      await page.keyboard.press(`${app.mod}+e`);
      await until(page, () => window.__marxyHandle.sourceHarness()?.mode === 'source' && document.activeElement?.closest('.cm-content') != null);
      await page.keyboard.press(`${app.mod}+End`);
      await page.keyboard.type('Typed.');
      await page.keyboard.press(`${app.mod}+e`);
      await until(page, () => window.__marxyHandle.sourceHarness()?.mode === 'rendered' && /Typed\./.test(document.querySelector('#doc').textContent));
      await app.contentComplete();
    });
    holdBudget(assert, '50 KB of ], opened, typed in and read', ms, LIMIT_MS);
  });
});
