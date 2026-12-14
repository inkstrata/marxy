// A file read as code or as a log fills the pane from the gutter in Read, as Source does, whatever the column's
// placement: its page is marked (`data-marxy-page="lines"`) and the measure is lifted. A Markdown file opened next in the
// same pane has its column back. The Outline and find work on the filled page as on any other, and a big code file is
// marked once, as a small one is (below the size from which code opens in Source): nothing in the mark grows with the
// file. The demo's files, the whole app, WebKit.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test as nodeTest } from 'node:test';
import { bigFile } from '../../../scripts/lib/big-files.mjs';
import { closeHarness } from './support/two-pane.mjs';
import { panelSecs, panelText, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(() => closeHarness());

const demo = join(fileURLToPath(new URL('../../../', import.meta.url)), 'fixtures', 'demo');
const RS = '/demo/src/indexer.rs';
const LOG = '/demo/logs/build-2026-10-14.log';
const NOTE = '/demo/note.md';
const para = (n) => `${'Words that run on long enough to fill the measure and make the page tall. '.repeat(8)}(${n})\n`;
const FILES = {
  [RS]: readFileSync(join(demo, 'src/indexer.rs'), 'utf8'),
  [LOG]: readFileSync(join(demo, 'logs/build-2026-10-14.log'), 'utf8'),
  [NOTE]: `# A note\n\n${para(1)}\n${para(2)}`,
};
const WIDE = { width: 1920, height: 1080 };
/** The gutter at this width (base.css: 24 px from 30em). */
const GUTTER = 24;

/** Opens `path` in the pane and waits for its page: `ready` is a selector on the article that says it is in. */
async function open(page, path, ready) {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await page.waitForFunction(
    ({ p, ready }) => window.__marxyHandle.currentPath?.() === p && document.querySelector(`#doc:not([hidden]) ${ready}`) !== null,
    { p: path, ready },
  );
}

/** Where the article's first block of `selector` sits in its pane: its left and right edges from the pane's content box (the
    pane keeps a lane for its scrollbar on the right). */
const placeOf = (page, selector) =>
  page.evaluate((selector) => {
    const article = document.querySelector('#doc');
    const pane = article.closest('section.marxy-pane');
    const box = pane.getBoundingClientRect();
    const block = article.querySelector(selector).getBoundingClientRect();
    return {
      mark: article.getAttribute('data-marxy-page'),
      left: Math.round(block.left - box.left),
      right: Math.round(box.left + pane.clientWidth - parseFloat(getComputedStyle(pane).paddingRight) - block.right),
      width: Math.round(block.width),
      pane: pane.clientWidth,
    };
  }, selector);

test('code fills the pane from the gutter, a log the same, and a Markdown file next in the same pane has its column back', async () => {
  await withFrame({ files: FILES, open: [NOTE], viewport: WIDE }, async (page) => {
    await open(page, NOTE, 'h1');
    const column = await placeOf(page, 'p');
    assert.equal(column.mark, null, 'a Markdown page is not marked');
    assert.ok(column.left > 100, `the column sits in from the pane's edge (${column.left} px)`);

    await open(page, RS, 'pre.marxy-run');
    const code = await placeOf(page, 'pre.marxy-run');
    assert.equal(code.mark, 'lines');
    assert.ok(Math.abs(code.left - GUTTER) <= 2, `the code starts at the gutter: ${code.left} px from the pane's edge`);
    assert.ok(Math.abs(code.right - GUTTER) <= 2, `and runs to the pane's end, less the gutter: ${code.right} px left over of ${code.pane}`);

    await open(page, LOG, 'pre.language-log.marxy-run');
    const log = await placeOf(page, 'pre.language-log.marxy-run');
    assert.equal(log.mark, 'lines');
    assert.ok(Math.abs(log.left - GUTTER) <= 2, `the log starts at the gutter: ${log.left} px`);
    assert.ok(Math.abs(log.right - GUTTER) <= 2, `and runs to the pane's end: ${log.right} px left over`);
    // The times sit inside the log's box, not off its left edge.
    const time = await page.evaluate(() => {
      const t = document.querySelector('#doc pre.language-log.marxy-run .marxy-log-time');
      const pane = document.querySelector('#doc').closest('section.marxy-pane').getBoundingClientRect();
      return t ? Math.round(t.getBoundingClientRect().left - pane.left) : null;
    });
    if (time !== null) assert.ok(time >= GUTTER - 1, `a log's time is inside the pane's gutter: ${time} px`);

    await open(page, NOTE, 'h1');
    const back = await placeOf(page, 'p');
    assert.equal(back.mark, null, 'the mark goes with the code');
    assert.deepEqual([back.left, back.width], [column.left, column.width], 'the column is where it was');
  });
});

test('the Outline and find work on a filled page', async () => {
  await withFrame({ files: FILES, open: [NOTE], viewport: WIDE }, async (page, { mod }) => {
    await open(page, RS, 'pre.marxy-run');
    assert.match(await panelText(page, 'outline'), /no parts to list/);
    await open(page, LOG, 'pre.language-log.marxy-run');
    assert.ok((await panelSecs(page, 'outline')).some(([t]) => t === 'Levels'), 'a log lists its levels');

    await open(page, RS, 'pre.marxy-run');
    await page.click('#doc pre.marxy-run', { position: { x: 40, y: 10 } });
    await page.keyboard.press(`${mod}+KeyF`);
    await page.waitForSelector('.marxy-find input:focus');
    await page.keyboard.type('fn ');
    await page.waitForFunction(() => /^\d+ of \d+$/.test(document.querySelector('.marxy-find-count')?.textContent?.trim() ?? ''));
    const hit = await page.evaluate(() => {
      const current = [...(CSS.highlights.get('marxy-find-current') ?? [])][0];
      const pane = document.querySelector('#doc').closest('section.marxy-pane').getBoundingClientRect();
      if (!current) return null;
      const r = current.getBoundingClientRect();
      return { inArticle: document.querySelector('#doc').contains(current.startContainer), left: r.left - pane.left, top: r.top, bottom: r.bottom };
    });
    assert.ok(hit?.inArticle, 'the current match is on the page');
    assert.ok(hit.left >= 24 && hit.top >= 0 && hit.bottom <= 1080, `and in view: ${JSON.stringify(hit)}`);
    assert.equal(await page.evaluate(() => document.querySelector('#doc').getAttribute('data-marxy-page')), 'lines', 'find leaves the mark');
  });
});

test('a big code file is marked once, as a small one is', async () => {
  const big = await bigFile('code-ts', 900_000);
  const BIG = `/demo/${big.name}`;
  await withFrame({ files: { ...FILES, [BIG]: big.text, '/demo/small.ts': 'export const a = 1;\n' }, open: [NOTE], viewport: WIDE }, async (page) => {
    await open(page, NOTE, 'h1');
    // Every write of the mark on the article, from here on.
    await page.evaluate(() => {
      window.__pageMarks = 0;
      const article = document.querySelector('#doc');
      new MutationObserver((records) => (window.__pageMarks += records.length)).observe(article, { attributes: true, attributeFilter: ['data-marxy-page'] });
    });
    const writes = async (path) => {
      await page.evaluate(() => (window.__pageMarks = 0));
      await open(page, path, 'pre.marxy-run');
      await page.evaluate(() => window.__marxyHandle.contentComplete());
      return page.evaluate(() => ({ marks: window.__pageMarks, mark: document.querySelector('#doc').getAttribute('data-marxy-page'), runs: document.querySelectorAll('#doc pre.marxy-run').length }));
    };
    const small = await writes('/demo/small.ts');
    await open(page, NOTE, 'h1');
    const large = await writes(BIG);
    assert.equal(small.mark, 'lines');
    assert.equal(large.mark, 'lines');
    assert.ok(large.runs > 50, `the big file is many pieces (${large.runs})`);
    assert.equal(large.marks, small.marks, `the mark is written as often for ${large.runs} pieces as for ${small.runs}`);
    const place = await placeOf(page, 'pre.marxy-run');
    assert.ok(Math.abs(place.left - GUTTER) <= 2, `the big file fills from the gutter too: ${place.left} px`);
  });
});
