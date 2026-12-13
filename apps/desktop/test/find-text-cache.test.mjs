// Rendered find's block cache: the text each top-level block shows, kept once per version of the page's text, and what
// find matches against. It must equal the DOM walk (`collectText` over the article) on every fixture, with the blocks
// still to be appended read too (less the separator the index puts after each block with text, so a phrase never spans two blocks), so the count is the file's; a Range is put only on a mounted match, by reading the
// block the match is in; a query typed over the same page walks no more of the DOM than the matches' own blocks; and
// the cache is made in slices that stop when the page's text changes. Booted on the shipped skeleton over the memory
// shell (test/support/two-pane.mjs), WebKit.
import { strict as assert } from 'node:assert';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { after, test as nodeTest } from 'node:test';
import { webkit } from 'playwright';
import { launchWebkit } from '../../../scripts/playwright-webkit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';

const skip = !existsSync(webkit.executablePath()) && process.env.MARXY_BROWSER_TESTS_REQUIRED !== '1'
  ? 'Playwright WebKit is not installed here; MARXY_BROWSER_TESTS_REQUIRED=1 makes this a failure'
  : false;
const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(() => closeHarness());

const corpus = new URL('../../../fixtures/corpus/', import.meta.url);
const FIXTURES = Object.fromEntries(
  readdirSync(corpus)
    .filter((name) => name.endsWith('.md'))
    .map((name) => [`/r/${name}`, readFileSync(new URL(name, corpus), 'utf8')]),
);

/** Paragraphs enough for about `size` characters; every 50th holds "zephyr" once. */
function longDocument(size) {
  const parts = ['# A long page\n'];
  let total = 0;
  for (let i = 0; total < size; i++) {
    const word = i % 50 === 7 ? ' A zephyr crossed it.' : '';
    const para = `Paragraph ${i} runs on about the lamps and the river and the long road home, so that the column fills and wraps across several lines.${word}`;
    parts.push(i % 200 === 0 ? `## Part ${i / 200}\n\n${para}` : para);
    total += para.length + 2;
  }
  return parts.join('\n\n') + '\n';
}

const files = { ...FIXTURES, '/r/long.md': longDocument(900_000) };

async function withPage(open, fn) {
  const browser = await launchWebkit();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    // The page is held part-mounted, on screen, until `window.__holdMount` is cleared (as find-copy-mounting does).
    await page.addInitScript(() => {
      window.__holdMount = true;
      document.addEventListener('DOMContentLoaded', () => {
        const doc = document.getElementById('doc');
        if (!doc) return;
        Object.defineProperty(doc, 'hidden', {
          configurable: true,
          get() { return window.__holdMount === true || this.hasAttribute('hidden'); },
          set(v) { this.toggleAttribute('hidden', Boolean(v)); },
        });
      });
    });
    await bootTwoPanes(page, { files, open: [open] });
    const mod = (await page.evaluate(() => navigator.platform)) === 'MacIntel' ? 'Meta' : 'Control';
    await fn(page, mod);
  } finally {
    await browser.close();
  }
}

test('the cache equals the DOM walk on every fixture, and a Range put through it reads the text it was asked for', async () => {
  await withPage('/r/01-long-technical.md', async (page) => {
    await page.evaluate(() => { window.__holdMount = false; });
    const names = Object.keys(FIXTURES);
    const results = [];
    for (const name of names) {
      results.push(
        await page.evaluate(async (name) => {
          const handle = window.__marxyHandle;
          await handle.open(name);
          await handle.contentComplete();
          const article = document.getElementById('doc');
          const { createBlockCache } = await import('/src/find/text-cache.ts');
          const { collectText, placeRange } = await import('/src/find/walk.ts');
          const walked = createBlockCache(article).walk();
          const dom = collectText(article).pieces.join('');
          const text = walked.index.text;
          // Ranges over spans spread through the text: what the Range reads is what the cache says is there (a match that
          // touches an invisible-character marker is widened to the whole marker, so only the unwidened are compared).
          const bad = [];
          for (let k = 0; k < 40 && dom.length > 0; k++) {
            const start = Math.floor((text.length - 1) * (k / 40));
            const end = Math.min(text.length, start + 9);
            if (text.slice(start, end).includes('\u0000')) continue;
            const range = document.createRange();
            if (!placeRange(range, walked, { start, end })) { bad.push({ start, why: 'not placed' }); continue; }
            const read = range.toString();
            if (!read.includes(walked.index.text.slice(start, end)) && read.length === end - start) bad.push({ start, read });
          }
          return { name, equal: text.replaceAll('\u0000', '') === dom, length: dom.length, bad: bad.slice(0, 3) };
        }, name),
      );
    }
    const unequal = results.filter((r) => !r.equal).map((r) => r.name);
    assert.deepEqual(unequal, [], 'the cache equals the DOM walk');
    assert.ok(results.filter((r) => r.length > 0).length >= names.length - 3, 'the fixtures have text to compare');
    assert.deepEqual(results.filter((r) => r.bad.length > 0).map((r) => [r.name, r.bad]), []);
  });
});

test('on a page still mounting the cache holds the whole file, and the text is the same once the rest is in', async () => {
  await withPage('/r/long.md', async (page) => {
    const mounting = await page.evaluate(async () => {
      const { createBlockCache, blocksOf } = await import('/src/find/text-cache.ts');
      const { collectText, inPage, placeRange } = await import('/src/find/walk.ts');
      const { pendingBlocks } = await import('/src/render/progressive.ts');
      const article = document.getElementById('doc');
      const pending = pendingBlocks(article);
      if (!pending) return null;
      const cache = createBlockCache(article);
      const walked = cache.walk();
      const mountedText = collectText(article).pieces.join('');
      const rest = collectText(pending).pieces.join('');
      const last = walked.index.text.length - 3;
      const range = document.createRange();
      return {
        whole: walked.index.text.replaceAll('\u0000', '') === mountedText + rest,
        more: rest.length > 0,
        blocks: blocksOf(article).length,
        lastInPage: inPage(walked, last),
        firstInPage: inPage(walked, 3),
        lastPlaced: placeRange(range, walked, { start: last, end: last + 2 }),
        text: walked.index.text,
      };
    });
    assert.ok(mounting, 'the page is still mounting');
    assert.ok(mounting.more, 'blocks are waiting');
    assert.ok(mounting.whole, 'the cache is the mounted text and then the waiting blocks');
    assert.equal(mounting.firstInPage, true);
    assert.equal(mounting.lastInPage, false, 'a match in a block not appended is not in the page');
    assert.equal(mounting.lastPlaced, false, 'and has no Range');
    await page.evaluate(() => { window.__holdMount = false; });
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    const after = await page.evaluate(async () => {
      const { collectText } = await import('/src/find/walk.ts');
      return collectText(document.getElementById('doc')).pieces.join('');
    });
    assert.equal(after, mounting.text.replaceAll('\u0000', ''), 'appending the blocks moves them and changes no text');
  });
});

test('entries are made once per version of the text, in slices that stop when the text changes', async () => {
  await withPage('/r/long.md', async (page) => {
    await page.evaluate(() => { window.__holdMount = false; });
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    const r = await page.evaluate(async () => {
      const { createBlockCache, blocksOf } = await import('/src/find/text-cache.ts');
      const article = document.getElementById('doc');
      const total = blocksOf(article).length;
      const cache = createBlockCache(article);
      cache.walk();
      const first = cache.stats.made;
      cache.walk();
      const second = cache.stats.made;
      cache.invalidate();
      cache.walk();
      const third = cache.stats.made;
      // A warm starts after the caller's task, in slices, and a change to the text before it ends stops it.
      cache.invalidate();
      const warming = cache.warm();
      cache.invalidate();
      const cancelled = await warming;
      const made = cache.stats.made;
      const result = await cache.warm();
      return { total, first, second, third, cancelled, afterCancel: made - third, result, warmed: cache.stats.made - made };
    });
    assert.equal(r.first, r.total, 'the first walk made every block');
    assert.equal(r.second, r.first, 'a second walk over the same text made none');
    assert.equal(r.third, r.first * 2, 'a changed text is read again, once');
    assert.equal(r.cancelled, 'cancelled', 'a change to the text stops the warm in flight');
    assert.equal(r.afterCancel, 0, 'and made nothing');
    assert.equal(r.result, 'done');
    assert.equal(r.warmed, r.total, 'the warm that ran to the end made every block');
  });
});

test('a block whose nodes no longer read as its entry is dropped, and find is told', async () => {
  await withPage('/r/01-long-technical.md', async (page) => {
    await page.evaluate(() => { window.__holdMount = false; });
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    const r = await page.evaluate(async () => {
      const { createBlockCache } = await import('/src/find/text-cache.ts');
      const { placeRange } = await import('/src/find/walk.ts');
      const article = document.getElementById('doc');
      let told = 0;
      const cache = createBlockCache(article, { onStale: () => { told += 1; } });
      const walked = cache.walk();
      const p = [...article.querySelectorAll(':scope > p')].find((el) => el.firstChild?.nodeType === Node.TEXT_NODE && el.firstChild.data.length > 20 && walked.index.text.indexOf(el.firstChild.data.slice(0, 15)) >= 0);
      const at = walked.index.text.indexOf(p.firstChild.data.slice(0, 15));
      p.firstChild.data = `${p.firstChild.data}CHANGED`;
      const range = document.createRange();
      const placed = placeRange(range, walked, { start: at, end: at + 5 });
      const again = cache.walk();
      return { placed, told, changed: again.index.text !== walked.index.text };
    });
    assert.equal(r.placed, false, 'no Range on text that is not what the cache says');
    assert.equal(r.told, 1);
    assert.equal(r.changed, true, 'the next walk reads the block again');
  });
});

test('a second query over the same page reads only the blocks of its matches, not the page', async () => {
  await withPage('/r/long.md', async (page, mod) => {
    await page.evaluate(() => { window.__holdMount = false; });
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    await page.keyboard.press(`${mod}+KeyF`);
    await page.keyboard.type('zephyr');
    const counted = (q) => page.waitForFunction(
      (q) => document.querySelector('.marxy-find input')?.value === q && /^\d+ of \d+$/.test(document.querySelector('.marxy-find-count')?.textContent ?? ''),
      q,
      { timeout: 30_000 },
    );
    await counted('zephyr');
    const total = await page.evaluate(async () => (await import('/src/find/walk.ts')).collectText(document.getElementById('doc')).nodes.length);
    await page.evaluate(() => {
      const proto = TreeWalker.prototype;
      const next = proto.nextNode;
      window.__visited = 0;
      proto.nextNode = function () { window.__visited += 1; return next.call(this); };
    });
    await page.fill('.marxy-find input', 'crossed');
    await counted('crossed');
    const visited = await page.evaluate(() => window.__visited);
    const matches = Number((await page.textContent('.marxy-find-count')).split(' of ')[1]);
    assert.ok(matches > 10, `the second query has matches: ${matches}`);
    assert.ok(visited < total / 4, `the second query visited ${visited} nodes of the page's ${total}`);
  });
});
