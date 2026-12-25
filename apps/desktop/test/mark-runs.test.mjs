// A file of one mark over and over, as a damaged table or a file someone sent may be, opens and is worked in like any
// other of its size: the page shows its text, Source takes typing, and Read shows what was typed. Each `]` used to walk
// back over the whole paragraph, so 30 KB of them held the window for a minute over these steps.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { holdBudget, skip, timed, until, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const SIZE = 30_000;
const FILES = {
  '/r/home.md': '# Home\n\nStart here.\n',
  '/r/words.md': `${'some words here '.repeat(SIZE / 16)}\n\nThe end.\n`,
  '/r/brackets.md': `${']'.repeat(SIZE)}\n\nThe end.\n`,
};
const NAME = '30 KB of ], opened, typed in and read';
// Ordinary text of the same size is the measure, so the machine's speed is not. The two take about as long.
const TIMES_WORDS = 5;

/** Opens `path`, types at its end in Source and goes back to Read; `shown` is asked of the page's text at the start. */
async function workedIn(page, app, path, shown) {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await app.contentComplete();
  shown(await page.evaluate(() => document.querySelector('#doc').textContent));
  await page.keyboard.press(`${app.mod}+e`);
  await until(page, () => window.__marxyHandle.sourceHarness()?.mode === 'source' && document.activeElement?.closest('.cm-content') != null);
  await page.keyboard.press(`${app.mod}+End`);
  await page.keyboard.type('Typed.');
  await page.keyboard.press(`${app.mod}+e`);
  await until(page, () => window.__marxyHandle.sourceHarness()?.mode === 'rendered' && /Typed\./.test(document.querySelector('#doc').textContent));
  await app.contentComplete();
}

test('30 KB of ] opens, takes typing in Source and is read again, in the time of ordinary text', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    const [, words] = await timed('30 KB of words', () => workedIn(page, app, '/r/words.md', (text) => assert.match(text, /The end\./)));
    const [, ms] = await timed('30 KB of ]', () =>
      workedIn(page, app, '/r/brackets.md', (text) => {
        assert.equal(text.match(/\]/g)?.length, SIZE, 'every bracket is on the page');
        assert.match(text, /The end\./);
      }),
    );
    holdBudget(assert, NAME, ms, TIMES_WORDS * words);
  });
});
