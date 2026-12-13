// Moving a section of the Outline whose heading words repeat: the cursor stays on the section that moved, so the same
// key pressed again moves it again instead of moving the other section back. Playwright WebKit.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const DOC = '/w/notes.md';
const TEXT = '# Top\n\n## Notes\n\nalpha\n\n## Notes\n\nbeta\n\n## Notes\n\ngamma\n';
const FILES = { '/w/.git/HEAD': 'ref: refs/heads/main\n', [DOC]: TEXT };

const cur = (page) => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow ?? null);
const bodies = (page) =>
  page.evaluate((p) => {
    const store = window.__marxyHandle.panes().panes.find((x) => x.path() === p).content.store();
    return [...new TextDecoder().decode(store.snapshot().buffer.bytes).matchAll(/\n(alpha|beta|gamma)\n/g)].map((m) => m[1]);
  }, DOC);

test('a repeated heading moved twice by the keys moves the same section twice', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page) => {
    await showPanel(page, 'outline');
    await page.waitForSelector('.marxy-drawer [data-marxy-left-row="h:notes-3"]');
    await page.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
    await page.waitForFunction(() => document.querySelector('.marxy-drawer').contains(document.activeElement));
    for (let i = 0; i < 10 && (await cur(page)) !== 'h:notes-3'; i++) await page.keyboard.press('j');
    assert.equal(await cur(page), 'h:notes-3', 'the cursor is on the third Notes');
    await page.keyboard.press('Alt+ArrowUp');
    await page.waitForFunction(async (p) => {
      const store = window.__marxyHandle.panes().panes.find((x) => x.path() === p).content.store();
      return new TextDecoder().decode(store.snapshot().buffer.bytes).indexOf('gamma') < new TextDecoder().decode(store.snapshot().buffer.bytes).indexOf('beta');
    }, DOC);
    await page.waitForFunction(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow === 'h:notes-2');
    await page.keyboard.press('Alt+ArrowUp');
    await page.waitForFunction(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow === 'h:notes');
    assert.deepEqual(await bodies(page), ['gamma', 'alpha', 'beta'], 'the section that was moved is the one that moved again');
  });
});
