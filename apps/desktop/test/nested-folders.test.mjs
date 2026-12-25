// With no repository, a file opened in a folder and one opened in a folder under it make both folders places. Whichever
// came first, Search counts each file and each match once, Places shows each file under the nearer folder, and closing the
// inner folder's tab leaves its files to the outer one.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { drawerShows, showPanel, withFrame } from './support/frame.mjs';
import { idle, openBrowser, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(() => closeHarness());

const FILES = {
  '/notes/plan.md': '# Plan\n\nOne heron here, see `rota.md`.\n',
  '/notes/old/list.md': '# List\n\nA heron.\n\nAnother heron.\n',
  '/notes/work/log.md': '# Log\n\nThe heron again.\n',
  '/notes/work/2026/rota.md': '# Rota\n\nHeron.\n',
};
const OUTER = '/notes/plan.md';
const INNER = '/notes/work/log.md';

const heading = (page) => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-body .marxy-l-sec span')?.textContent ?? '');
const rows = (page, prefix) =>
  page.evaluate((prefix) => [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row]')].map((e) => e.dataset.marxyLeftRow).filter((k) => k.startsWith(prefix)), prefix);

async function search(page) {
  await page.evaluate(() => window.__marxyHandle.frame().left.show('search', { q: 'heron', scope: 'grep' }));
  await drawerShows(page, 'search');
  await page.waitForFunction(() => /match/.test(document.querySelector('.marxy-drawer .marxy-l-body .marxy-l-sec span')?.textContent ?? ''));
  return { said: await heading(page), hits: (await rows(page, 'h:')).sort() };
}

async function open(page, path) {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, path);
  await page.evaluate(() => window.__marxyHandle.index.settled());
  await idle(page);
}

const roots = (page) => page.evaluate(() => [...window.__marxyHandle.index.roots()].sort());
const HITS = ['h:/notes/old/list.md:2', 'h:/notes/old/list.md:4', 'h:/notes/plan.md:2', 'h:/notes/work/2026/rota.md:2', 'h:/notes/work/log.md:2'];

for (const [name, first, second] of [
  ['the outer folder first', OUTER, INNER],
  ['the inner folder first', INNER, OUTER],
]) {
  test(`${name}: Search and Places have each file once, and closing the inner tab leaves them`, async () => {
    await withFrame({ files: FILES, open: [first], launch: openBrowser }, async (page) => {
      await open(page, second);
      assert.deepEqual(await roots(page), ['/notes', '/notes/work']);

      const both = await search(page);
      assert.match(both.said, /^5 matches in 4 files/);
      assert.deepEqual(both.hits, HITS);

      await showPanel(page, 'places');
      const places = await page.evaluate(() =>
        [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row^="g:root:"]')].map((e) => `${e.dataset.marxyLeftRow.slice(7)} ${/(\d+)\s*$/.exec(e.textContent)?.[1]}`).sort(),
      );
      assert.deepEqual(places, ['/notes 2', '/notes/work 2'], 'neither place is empty');
      const files = (await rows(page, 'f:')).sort();
      assert.deepEqual(files, [...new Set(files)], 'no file has two rows');
      assert.ok(files.includes(`f:${INNER}`) && files.includes(`f:${OUTER}`), files.join(' '));

      const listed = await page.evaluate(() => window.__marxyHandle.index.entries().map((e) => e.path).sort());
      assert.deepEqual(listed, Object.keys(FILES).sort());

      // The inner folder's tab is closed: its files are found as before.
      await page.evaluate((p) => {
        const { tabs } = window.__marxyHandle.frame();
        return tabs.close(tabs.model.tabs.find((t) => t.path === p).id);
      }, INNER);
      await page.waitForFunction(() => window.__marxyHandle.index.roots().length === 1);
      assert.deepEqual(await roots(page), ['/notes']);
      const one = await search(page);
      assert.match(one.said, /^5 matches in 4 files/);
      assert.deepEqual(one.hits, HITS);
    });
  });
}
