// Where the mark of what was taken out stands when the page draws nothing for the text after it:
// in WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip } from './support/frame.mjs';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes } from './support/two-pane.mjs';

const PLAN = '/r/plan.md';

async function walked(before, after, fn) {
  const browser = await openBrowser();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.stack));
    await bootTwoPanes(page, { files: { [PLAN]: before }, open: [PLAN], guard: true, full: true });
    await page.waitForSelector('[data-marxy-head="0"]');
    await page.evaluate(([p, t]) => window.__outside(p, t), [PLAN, after]);
    await page.waitForFunction(() => document.querySelector('[data-marxy-head="0"] [data-marxy-chip="changed"]:not([hidden]) > span')?.textContent === 'Changed · 1 place');
    await page.keyboard.press('w');
    await fn(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

const long = Array.from({ length: 80 }, (_, i) => `Paragraph ${i} with enough said here to scroll.`).join('\n\n');
for (const [name, head, foot] of [
  ['link definitions at the foot', '# Plan\n\nKept [here][a].\n\n', '[a]: https://example.com/a\n[b]: https://example.com/b\n'],
  ['a comment with text after it', '# Plan\n\nKept here.\n\n', '<!-- a note -->\n\nThe end.\n'],
  ['link definitions below a long page', `# Plan\n\n${long}\n\nKept [here][a].\n\n`, '[a]: https://example.com/a\n'],
])
  nodeTest(`a paragraph taken out before ${name} is marked after the last part drawn before it`, { skip, timeout: 120_000 }, () =>
    walked(`${head}Taken out.\n\n${foot}`, `${head}${foot}`, async (page) => {
      await page.waitForSelector('.marxy-since-mark[data-marxy-since="removed"][data-marxy-since-at]');
      await page.waitForFunction(() => {
        const mark = document.querySelector('.marxy-since-mark').getBoundingClientRect();
        const kept = [...document.querySelectorAll('.marxy-article p')].find((p) => p.textContent.startsWith('Kept')).getBoundingClientRect();
        return Math.abs(mark.top - kept.bottom) < 3 && mark.top > 0 && mark.bottom < innerHeight;
      });
      assert.equal(await page.evaluate(() => document.body.textContent.includes('text the page does not show')), false);
      assert.match(await page.evaluate(() => document.querySelector('.marxy-cursor')?.textContent ?? ''), /^Kept/);
    }));
