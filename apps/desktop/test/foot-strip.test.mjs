// The Foot: the strip a kind offers, drawn by the pane under its page. A database's tables and views and the folder's
// pictures sit in it one height and one look: an item picked opens it, the current one is marked, a narrow window
// scrolls it sideways with nothing spilling past the page, a split window has one Foot per pane, and a folder of
// thousands of pictures draws only what the strip shows. The files are the demo's (fixtures/demo). Playwright WebKit.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as nodeTest } from 'node:test';
import { skip, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const demo = join(fileURLToPath(new URL('../../../', import.meta.url)), 'fixtures', 'demo');
const bytes = (rel) => readFileSync(join(demo, rel));
const IMAGES = ['tidemark-icon.png', 'tide-chart.png', 'harbour-at-low-water.jpg', 'boat-ribs.jpg', 'buoy.gif', 'ferry.webp', 'sketch.svg', 'IMG_0417.heic'];
const FILES = {
  '/r/README.md': '# Here\n',
  '/r/data/gauges.sqlite': bytes('data/gauges.sqlite'),
  ...Object.fromEntries(IMAGES.map((n) => [`/r/images/${n}`, bytes(`images/${n}`)])),
};

const imageReady = (page) => page.waitForFunction(() => (document.querySelector('.marxy-imgpic')?.naturalWidth ?? 0) > 0);
/** The Foot of pane `slot` as the reader sees it: where it stands against its pane and its page, and its items. */
const footOf = (page, slot = 0) =>
  page.evaluate((slot) => {
    const pane = document.querySelector(`.marxy-pane[data-marxy-pane="${slot}"]`);
    const foot = pane?.querySelector(':scope > .marxy-foot');
    if (!pane || !foot) return null;
    const box = (e) => {
      const r = e.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) };
    };
    const mount = pane.querySelector(':scope > .marxy-viewer-mount');
    return {
      role: foot.getAttribute('role'),
      label: foot.getAttribute('aria-label'),
      foot: box(foot),
      pane: box(pane),
      mount: box(mount),
      under: foot.previousElementSibling === mount,
      marked: pane.hasAttribute('data-marxy-foot'),
      items: [...foot.querySelectorAll('.marxy-foot-item')].map((b) => ({ id: b.getAttribute('data-marxy-foot-item'), on: b.getAttribute('aria-selected') === 'true', size: Number(b.getAttribute('aria-setsize')), ...box(b) })),
      scroll: { left: foot.scrollLeft, width: foot.scrollWidth, client: foot.clientWidth },
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  }, slot);

test('the Foot sits under each kind’s page, one height: a database’s tables as a tab list, the folder’s pictures as a list', async () => {
  await withApp({ files: FILES, open: ['/r/data/gauges.sqlite'] }, async (page, { until }) => {
    await page.waitForSelector('.marxy-tbl-grid tbody tr');
    await until(() => document.querySelector('.marxy-foot'));
    const db = await footOf(page);
    assert.equal(db.role, 'tablist');
    assert.equal(db.label, 'Tables and views in gauges.sqlite');
    assert.equal(db.under, true, 'after the viewer mount, in the pane');
    assert.equal(db.marked, true);
    assert.equal(db.foot.bottom, db.pane.bottom, 'at the pane’s foot');
    assert.equal(db.mount.bottom, db.foot.top, 'the page ends where the Foot begins');
    assert.equal(await page.$eval('.marxy-tpage', (n) => n.closest('.marxy-viewer-mount') !== null), true, 'the page is still the mount’s');
    await page.evaluate(() => window.__marxyHandle.open('/r/images/harbour-at-low-water.jpg'));
    await imageReady(page);
    await until(() => document.querySelector('.marxy-foot[role="listbox"]'));
    const img = await footOf(page);
    assert.equal(img.label, 'Images in images/');
    assert.equal(img.under, true);
    assert.equal(img.foot.height, db.foot.height, 'one height for both kinds');
    assert.equal(img.mount.bottom, img.foot.top);
    assert.equal(img.items.length, 8);
    // A page with no strip has no Foot, and its page takes the room back.
    await page.evaluate(() => window.__marxyHandle.open('/r/README.md'));
    await until(() => !document.querySelector('.marxy-foot') && !document.querySelector('[data-marxy-foot]'));
  });
});

test('picking an item opens it, and the current item is marked, in both kinds', async () => {
  await withApp({ files: FILES, open: ['/r/data/gauges.sqlite'] }, async (page, { until }) => {
    await page.waitForSelector('.marxy-tbl-grid tbody tr');
    await until(() => document.querySelector('.marxy-foot-item[aria-selected="true"]')?.getAttribute('data-marxy-foot-item') === 'stations');
    await page.click('.marxy-foot-item[data-marxy-foot-item="readings"]');
    await until(() => document.querySelector('.marxy-tbl-title')?.textContent === 'readings');
    let foot = await footOf(page);
    assert.deepEqual(foot.items.filter((i) => i.on).map((i) => i.id), ['readings'], 'one item marked: the one shown');
    // A tab list is one stop for Tab: only the current tab takes focus.
    assert.deepEqual(await page.$$eval('.marxy-foot-item', (els) => els.filter((b) => b.tabIndex === 0).map((b) => b.getAttribute('data-marxy-foot-item'))), ['readings']);
    await page.focus('.marxy-foot-item[aria-selected="true"]');
    await page.keyboard.press('End');
    await until(() => document.querySelector('.marxy-tbl-title')?.textContent === 'Schema');
    await until(() => document.activeElement?.getAttribute('data-marxy-foot-item') === '\u0000schema');
    await page.keyboard.press('Home');
    await until(() => document.querySelector('.marxy-tbl-title')?.textContent === 'stations');

    await page.evaluate(() => window.__marxyHandle.open('/r/images/harbour-at-low-water.jpg'));
    await imageReady(page);
    await until(() => document.querySelector('.marxy-foot-item[aria-selected="true"]')?.getAttribute('data-marxy-foot-item') === '/r/images/harbour-at-low-water.jpg');
    await page.click('.marxy-foot-item[data-marxy-foot-item="/r/images/ferry.webp"]');
    await until(() => window.__marxyHandle.panes().focused.path() === '/r/images/ferry.webp');
    await until(() => document.querySelector('.marxy-foot-item[aria-selected="true"]')?.getAttribute('data-marxy-foot-item') === '/r/images/ferry.webp');
    foot = await footOf(page);
    assert.equal(foot.items.filter((i) => i.on).length, 1);
    // Every picture is a stop, and the page's own → still steps from one (round the folder, as the image page does).
    assert.equal(await page.$$eval('.marxy-foot-item', (els) => els.every((b) => b.tabIndex === 0)), true);
    await page.focus('.marxy-foot-item[aria-selected="true"]');
    await page.keyboard.press('ArrowRight');
    await until(() => window.__marxyHandle.panes().focused.path() === '/r/images/harbour-at-low-water.jpg');
  });
});

test('picking an item keeps the keyboard on it, so the arrows still step, and the items stay in list order', async () => {
  await withApp({ files: FILES, open: ['/r/data/gauges.sqlite'] }, async (page, { until }) => {
    await page.waitForSelector('.marxy-tbl-grid tbody tr');
    await until(() => document.querySelector('.marxy-foot-item[aria-selected="true"]')?.getAttribute('data-marxy-foot-item') === 'stations');
    await page.click('.marxy-foot-item[data-marxy-foot-item="readings"]');
    await until(() => document.querySelector('.marxy-tbl-title')?.textContent === 'readings');
    await until(() => document.activeElement?.getAttribute('data-marxy-foot-item') === 'readings');
    const order = () =>
      page.$$eval('.marxy-foot-item', (els) => els.map((b) => Number(b.getAttribute('aria-posinset'))));
    const sorted = (a) => a.every((n, i) => i === 0 || a[i - 1] < n);
    assert.equal(sorted(await order()), true, 'in list order after a click');
    await page.keyboard.press('ArrowLeft');
    await until(() => document.querySelector('.marxy-tbl-title')?.textContent === 'stations');
    await until(() => document.activeElement?.getAttribute('data-marxy-foot-item') === 'stations');
    await page.keyboard.press('ArrowRight');
    await until(() => document.querySelector('.marxy-tbl-title')?.textContent === 'readings');
    assert.equal(sorted(await order()), true, 'in list order after the keys');
  });
});

test('in a narrow window the Foot scrolls sideways and nothing spills past the page', async () => {
  await withApp({ files: FILES, open: ['/r/data/gauges.sqlite'], viewport: { width: 520, height: 700 } }, async (page, { until }) => {
    await page.waitForSelector('.marxy-tbl-grid tbody tr');
    await until(() => document.querySelector('.marxy-foot'));
    let foot = await footOf(page);
    assert.ok(foot.scroll.width > foot.scroll.client, 'the tables do not fit');
    assert.ok(foot.foot.left >= foot.pane.left && foot.foot.right <= foot.pane.right, 'the Foot stays within its pane');
    assert.ok(foot.overflow <= 0, 'the window does not scroll sideways');
    // The wheel turns it sideways, and the items set apart at the end come into view.
    await page.mouse.move((foot.foot.left + foot.foot.right) / 2, foot.foot.top + foot.foot.height / 2);
    await page.mouse.wheel(0, 4000);
    await until(() => {
      const f = document.querySelector('.marxy-foot');
      const end = [...(f?.querySelectorAll('.marxy-foot-item') ?? [])].find((b) => b.textContent === 'Schema')?.getBoundingClientRect();
      return f && end && f.scrollLeft > 0 && end.right <= f.getBoundingClientRect().right + 1;
    });
    foot = await footOf(page);
    assert.ok(foot.overflow <= 0);
    await page.evaluate(() => window.__marxyHandle.open('/r/images/harbour-at-low-water.jpg'));
    await imageReady(page);
    await until(() => document.querySelector('.marxy-foot[role="listbox"]'));
    foot = await footOf(page);
    assert.ok(foot.scroll.width > foot.scroll.client, 'eight pictures do not fit');
    assert.ok(foot.foot.right <= foot.pane.right && foot.overflow <= 0);
    // The current picture is brought into the strip's view.
    const on = foot.items.find((i) => i.on);
    assert.ok(on && on.left >= foot.foot.left && on.right <= foot.foot.right, 'the current picture is in view');
  });
});

test('a split window has one Foot per pane, each under its own page', async () => {
  await withApp({ files: FILES, open: ['/r/data/gauges.sqlite', '/r/images/harbour-at-low-water.jpg'] }, async (page, { until }) => {
    await until(() => document.querySelectorAll('.marxy-pane > .marxy-foot').length === 2);
    const left = await footOf(page, 0);
    const right = await footOf(page, 1);
    assert.equal(left.role, 'tablist');
    assert.equal(right.role, 'listbox');
    for (const f of [left, right]) {
      assert.equal(f.under, true);
      assert.ok(f.foot.left >= f.pane.left - 1 && f.foot.right <= f.pane.right + 1, 'within its own pane');
      assert.equal(f.mount.bottom, f.foot.top);
    }
    assert.ok(left.foot.right <= right.foot.left + 1, 'side by side, not over each other');
    assert.equal(left.foot.height, right.foot.height);
    // A pick in one pane's Foot changes that pane alone.
    await page.click('[data-marxy-pane="0"] .marxy-foot-item[data-marxy-foot-item="surveys"]');
    await until(() => document.querySelector('[data-marxy-pane="0"] .marxy-tbl-title')?.textContent === 'surveys');
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes[1].path()), '/r/images/harbour-at-low-water.jpg');
  });
});

test('a folder of 3,000 pictures: the Foot draws the few on screen, says the whole count, and reaches the last', async () => {
  const png = bytes('images/tidemark-icon.png');
  const many = Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`/r/many/p${String(i).padStart(4, '0')}.png`, png]));
  await withApp({ files: { '/r/README.md': '# Here\n', ...many }, open: ['/r/many/p1500.png'] }, async (page, { until }) => {
    await imageReady(page);
    await until(() => document.querySelector('.marxy-foot-item[aria-selected="true"]')?.getAttribute('data-marxy-foot-item') === '/r/many/p1500.png');
    let foot = await footOf(page);
    assert.ok(foot.items.length > 3 && foot.items.length < 60, `a window of pictures, not 3,000 (${foot.items.length})`);
    assert.equal(foot.items[0].size, 3000, 'each says the whole count');
    assert.ok(foot.scroll.width > 3000 * 70, 'the strip is as wide as all of them');
    await page.$eval('.marxy-foot', (f) => {
      f.scrollLeft = f.scrollWidth;
    });
    await until(() => document.querySelector('.marxy-foot-item[data-marxy-foot-item="/r/many/p2999.png"]'));
    foot = await footOf(page);
    assert.ok(foot.items.length < 60, 'still a window');
    assert.ok(foot.items.some((i) => i.on), 'the current picture stays drawn, off the screen');
  });
});
