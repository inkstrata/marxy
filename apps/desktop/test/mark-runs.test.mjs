// A file of one mark over and over, as a damaged table or a file someone sent may be, opens and is worked in like any
// other of its size: the page shows its text, Source takes typing, and Read shows what was typed. Each `]` used to walk
// back over the whole paragraph, so 50 KB of them held the window for a minute and more over these steps.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { holdBudget, skip, timed, until, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const SIZE = 50_000;
const FILES = {
  '/r/home.md': '# Home\n\nStart here.\n',
  '/r/words.md': `${'some words here '.repeat(SIZE / 16)}\n\nThe end.\n`,
  '/r/brackets.md': `${']'.repeat(SIZE)}\n\nThe end.\n`,
};
const NAME = '50 KB of ], opened, typed in and read';
// Ordinary text of the same size is the measure, so the machine's speed is not. The two take about as long.
const TIMES_WORDS = 5;

/** Opens `path`, whose text starts with `start`, types at its end in Source and goes back to Read; gives the page's text as opened. */
async function workedIn(page, app, path, start) {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await until(page, (s) => document.querySelector('#doc').textContent.trimStart().startsWith(s), start, { timeout: 120_000 });
  await app.contentComplete();
  const shown = await page.evaluate(() => document.querySelector('#doc').textContent);
  await page.keyboard.press(`${app.mod}+e`);
  await until(page, () => window.__marxyHandle.sourceHarness()?.mode === 'source' && document.activeElement?.closest('.cm-content') != null, undefined, { timeout: 120_000 });
  await page.keyboard.press(`${app.mod}+End`);
  await page.keyboard.type('Typed.');
  await page.keyboard.press(`${app.mod}+e`);
  await until(page, () => window.__marxyHandle.sourceHarness()?.mode === 'rendered' && /Typed\./.test(document.querySelector('#doc').textContent), undefined, { timeout: 120_000 });
  await app.contentComplete();
  return shown;
}

test('50 KB of ] opens, takes typing in Source and is read again, in the time of ordinary text', async () => {
  // An app each: a file typed in and not saved asks before the next one opens.
  const each = async (path, start) => {
    let took;
    await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
      took = await timed(path, () => workedIn(page, app, path, start));
    });
    return took;
  };
  const [, words] = await each('/r/words.md', 'some words');
  const [shown, ms] = await each('/r/brackets.md', ']]]');
  assert.equal(shown.match(/\]/g).length, SIZE, 'every bracket is on the page');
  assert.match(shown, /The end\./);
  holdBudget(assert, NAME, ms, TIMES_WORDS * words);
});
