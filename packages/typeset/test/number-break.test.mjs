// An id, a date and a range stand on one line at every measure, and words joined by a hyphen still break at it. An id hung
// in the margin takes no room in its line.
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { after, before, test as nodeTest } from 'node:test';
import { webkit } from 'playwright';
import { startHarness } from './harness.mjs';

const skip =
  !existsSync(webkit.executablePath()) && process.env.MARXY_BROWSER_TESTS_REQUIRED !== '1'
    ? 'Playwright WebKit is not installed here; MARXY_BROWSER_TESTS_REQUIRED=1 makes this a failure'
    : false;
const test = (name, fn) => nodeTest(name, { skip }, fn);

let harness;
before(async () => {
  if (!skip) harness = await startHarness();
});
after(async () => {
  await harness?.close();
});

const set = (page) =>
  page.evaluate(async () => {
    window.controller = window.typeset.attach(document.getElementById('doc'), {
      lineBox: window.lineBox,
      glueStretchEm: 0.6,
      hyphenate: false,
      lastLineMinWidth: 0.33,
      hanging: 'none',
      scheduler: window.immediateScheduler(),
    });
    await window.controller.done;
  });

/** Which of `runs` stand on two lines, each cut where it breaks. */
const cut = (page, runs) =>
  page.evaluate((runs) => {
    const p = document.querySelector('#doc p');
    const chars = [];
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) for (let i = 0; i < n.data.length; i++) chars.push([n, i]);
    const text = p.textContent;
    const range = document.createRange();
    const out = [];
    for (const run of runs) {
      let last = null;
      let seen = '';
      const from = text.indexOf(run);
      if (from < 0) return [`${run} is not in the text`];
      for (let at = from; at < from + run.length; at++) {
        const [node, i] = chars[at];
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getBoundingClientRect();
        if (box.width === 0) continue;
        if (last !== null && box.top - last > 8) seen += '|';
        last = box.top;
        seen += text[at];
      }
      if (seen.includes('|')) out.push(seen);
    }
    return out;
  }, runs);

test('an id, a date and a range never break at a hyphen, at any measure from 24 to 60 ch', async () => {
  const runs = ['REL-WIN-12b', 'MT-02', '2026-11-26', '221-229', '221\u2013230', 'Q-06'];
  const text = 'The workflow REL-WIN-12b was read on 2026-11-26 with MT-02 beside it, at lines 221-229 and again 221\u2013230, where <strong>Q-06</strong> asks for a read-only file and a CI-only one, well-known as they are to everyone here.';
  const words = new Set();
  for (let ch = 24; ch <= 60; ch++) {
    const page = await harness.open(`<p data-marxy-s="0">${text}</p>`, { extraCss: `.marxy-article { max-width: ${ch}ch !important; }` });
    await set(page);
    assert.deepEqual(await cut(page, runs), [], `at ${ch} ch`);
    for (const seen of await cut(page, ['read-only', 'CI-only', 'well-known'])) words.add(seen);
    await page.close();
  }
  assert.ok(words.size >= 2, `words do break at their hyphen: ${[...words]}`);
});

test('an id hung in the margin is no part of the first line: the lines are those of the paragraph without it', async () => {
  const words = 'The first screen waits for a font that is never on the page, so nothing is painted for a second, and a reader on a slow disk sees an empty window for two of them before the words come in at last.';
  const lines = async (html) => {
    const page = await harness.open(html, { extraCss: '.marxy-article { max-width: 44ch !important; } .marxy-hung { float: left; width: 60px; margin-left: -60px; height: 20px; font-size: 12px; }' });
    await set(page);
    const out = await page.evaluate(() => {
      const range = document.createRange();
      const walker = document.createTreeWalker(document.querySelector('#doc p'), NodeFilter.SHOW_TEXT);
      const lines = [];
      let last = null;
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.parentElement.closest('.marxy-hung')) continue;
        for (let i = 0; i < n.data.length; i++) {
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          const box = range.getBoundingClientRect();
          if (box.width === 0) continue;
          if (last === null || box.top - last > 8) lines.push('');
          last = box.top;
          lines[lines.length - 1] += n.data[i];
        }
      }
      return lines.map((l) => l.trim());
    });
    await page.close();
    return out;
  };
  const plain = await lines(`<p data-marxy-s="0">${words}</p>`);
  assert.ok(plain.length >= 4);
  assert.deepEqual(await lines(`<p data-marxy-s="0"><span class="marxy-hung">REL-04</span> ${words}</p>`), plain);
});
