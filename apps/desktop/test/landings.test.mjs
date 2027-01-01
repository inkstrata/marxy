// A place gone to in a page of lines (a log, a .txt set as written) is on the screen: a match walked to in Search, a line
// named in the Line, a match of Find, the first error, a place put back; and none of them is taken back to the end of the
// page the reader was at just before. Playwright WebKit.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { drawerShows, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
const range = (n, f) => [...Array(n)].map((_, i) => f(i));
const VIEW = { width: 1280, height: 860 };

const LOG = '/r/tail.log';
const two = (n) => String(n).padStart(2, '0');
/** About 60 KB; the 300th entry is the one error. */
const entry = (i) => `2026-11-19T08:${two(Math.floor(i / 60) % 60)}:${two(i % 60)}.000Z ${i === 300 ? 'ERROR' : 'INFO '} api: GET /v2/stations/${i} 200 ${1 + (i % 37)} ms`;
const ENTRIES = 700;
const log = `${range(ENTRIES, entry).join('\n')}\n`;

const NOTICE = '/r/notice.txt';
const HITS = [40, 9000, 17990];
const tides = `${range(18_000, (i) => (HITS.includes(i) ? `   ${i} the Zeppelin moored at the quay` : `   High water ${i}   06:12   4.9 m`)).join('\n')}\n`;

/** Resolves once `needle` is drawn within the window, and stays so while the page is set; else says where it is. */
async function onScreen(page, needle, what) {
  const seen = () =>
    page.evaluate((needle) => {
      const { article, view } = window.__marxyHandle.panes().focused;
      const walk = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        const at = node.data.indexOf(needle);
        if (at < 0) continue;
        const r = document.createRange();
        r.setStart(node, at);
        r.setEnd(node, at + needle.length);
        const { top, bottom } = r.getBoundingClientRect();
        return { on: top >= 0 && bottom <= innerHeight, top: Math.round(top), scrollTop: Math.round(view.scroller.scrollTop) };
      }
      return { on: false, top: null };
    }, needle);
  for (let tries = 0; tries < 40 && !(await seen()).on; tries++) await frames(page, 6);
  await page.evaluate(() => window.__marxyHandle.contentComplete());
  await frames(page, 30);
  const now = await seen();
  assert.ok(now.on, `${what}: "${needle}" is on the screen ${JSON.stringify(now)}`);
}
const frames = (page, n) =>
  page.evaluate(async (n) => {
    for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r));
  }, n);

/** The reader at the end of the log, longer ago than a scroll of theirs is told by, and not so long that the end is let go. */
const atEnd = (page) =>
  page.evaluate(async () => {
    const { view } = window.__marxyHandle.panes().focused;
    view.scroller.scrollTop = view.scroller.scrollHeight;
    const since = performance.now();
    while (performance.now() - since < 700) await new Promise((r) => requestAnimationFrame(r));
    if (!view.atEnd()) throw new Error('the log is not at its end');
  });

test('a place gone to just after the end of a log was reached is not taken back to the end', async () => {
  await withFrame({ files: { [LOG]: log }, open: [LOG], viewport: VIEW }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    const byte = (i) => log.indexOf(entry(i));

    await atEnd(page);
    await page.evaluate((at) => window.__marxyHandle.panes().focused.view.restore({ path: '/r/tail.log', byteOffset: at, fraction: 0, mode: 'rendered' }), byte(350));
    await onScreen(page, 'stations/350 ', 'a place put back');

    await atEnd(page);
    await page.evaluate(async () => (await import('/src/commands/find.ts')).findInPane('stations/120 ', null, { focus: false }));
    await onScreen(page, 'stations/120 ', 'a match of Find');

    await atEnd(page);
    await page.evaluate(() => window.__marxyHandle.commands().find((c) => c.id === 'log.first-error').run({ showNotice() {}, closePalette() {} }));
    await onScreen(page, 'stations/300 ', 'the first error');
  });
});

test('the last line of a log is on the screen when it is gone to, by its place and by its number in the Line', async () => {
  await withFrame({ files: { [LOG]: log }, open: [LOG], viewport: VIEW }, async (page, { mod }) => {
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    const last = `stations/${ENTRIES - 1} `;
    await page.evaluate((at) => window.__marxyHandle.panes().focused.view.restore({ path: '/r/tail.log', byteOffset: at, fraction: 0, mode: 'rendered' }), log.indexOf(entry(ENTRIES - 1)));
    await onScreen(page, last, 'a place put back');

    await page.evaluate(() => (window.__marxyHandle.panes().focused.view.scroller.scrollTop = 0));
    await frames(page, 4);
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press(`${mod}+KeyK`);
    await page.waitForSelector('#marxy-palette[open]');
    await page.keyboard.type(`:${ENTRIES}`);
    await page.waitForFunction((n) => document.querySelector('#marxy-palette .marxy-palette-title')?.textContent === `Go to line ${n}`, ENTRIES);
    await page.keyboard.press('Enter');
    await onScreen(page, last, 'a line named in the Line');
  });
});

test('Search: Enter on a match far down a long .txt, and J to the others, bring each on the screen', async () => {
  await withFrame({ files: { [NOTICE]: tides, '/r/other.md': '# Other\n' }, open: ['/r/other.md'], viewport: VIEW }, async (page) => {
    const landed = () => page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, NOTICE);
    await page.evaluate((at) => window.__marxyHandle.open('/r/notice.txt', { at }), tides.indexOf('Zeppelin', tides.length - 2000));
    await landed();
    await page.waitForSelector('#doc [data-marxy-reading="written"]');
    await onScreen(page, `${HITS[2]} the Zeppelin`, 'a match a file is opened at');

    await page.evaluate(() => window.__marxyHandle.frame().left.show('search', { q: 'Zeppelin', scope: 'find' }));
    await drawerShows(page, 'search');
    const row = (i) => `.marxy-drawer [data-marxy-left-row="h:${NOTICE}:${HITS[i]}"]`;
    await page.waitForSelector(row(2));
    await page.evaluate(() => document.querySelector('.marxy-drawer').focus());
    const restOn = async (i) => {
      const cur = () => page.evaluate((s) => document.querySelector(s).classList.contains('marxy-l-cur'), row(i));
      for (let n = 0; n < 12 && !(await cur()); n++) await page.keyboard.press('j');
      assert.ok(await cur(), `the panel is on match ${i + 1}`);
    };
    for (const i of [0, 1]) {
      await restOn(i);
      await onScreen(page, `${HITS[i]} the Zeppelin`, `J on match ${i + 1}`);
    }
    await restOn(2);
    await page.keyboard.press('Enter');
    await onScreen(page, `${HITS[2]} the Zeppelin`, 'Enter on the last match');
  });
});

test('a place in the margin above a paragraph is put back in it, not at the paragraph', async () => {
  const NOTES = '/r/notes.md';
  const text = range(120, (i) => (i % 6 === 0 ? `## Watch ${i}` : `Watch ${i} saw the harbour lights go out one after another, and wrote each of them down. `.repeat(4))).join('\n\n');
  await withFrame({ files: { [NOTES]: text }, open: [NOTES], viewport: VIEW }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    const { lead, off } = await page.evaluate(async () => {
      const { view } = window.__marxyHandle.panes().focused;
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      const { scroller } = view;
      scroller.scrollTop = 3000;
      await frame();
      // Down to a margin at least 12 px of which is still under the reading line.
      while (!((view.position().lead ?? 0) >= 12)) scroller.scrollTop += 2;
      const place = view.position();
      const was = scroller.scrollTop;
      scroller.scrollTop = 0;
      for (let i = 0; i < 3; i++) await frame();
      view.restore(place);
      for (let i = 0; i < 20; i++) await frame();
      return { lead: place.lead, off: scroller.scrollTop - was };
    });
    assert.ok(Math.abs(off) <= 1, `the page is where it was, ${lead} px above the paragraph: off by ${off} px`);
  });
});
