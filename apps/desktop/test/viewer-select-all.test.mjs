// Select all on a viewer's page (a database, a Word page, a plain-text mail) selects that pane's page and nothing of the
// rail, the Places panel or the other pane: Copy after it does not carry them. The browser's own Select all takes the
// whole window. Markdown pages keep the page's own Select all.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const demo = join(fileURLToPath(new URL('../../../', import.meta.url)), 'fixtures', 'demo');
const DB = '/r/data/gauges.sqlite';
const DOCX = '/r/docs/harbour-survey-2026.docx';
const MAIL = '/r/mail/plain.eml';
const FILES = {
  '/r/README.md': '# Here\n\nSome text on the Markdown page.\n',
  [DB]: readFileSync(join(demo, 'data', 'gauges.sqlite')),
  [DOCX]: readFileSync(join(demo, 'documents', 'harbour-survey-2026.docx')),
  [MAIL]: 'From: Harbour Office <office@harbour.example>\r\nTo: lab@reader.example\r\nSubject: Low water\r\nDate: Mon, 02 Nov 2026 08:14:09 +0000\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nThe gauge at the north quay reads low this morning.\r\n',
};

const modOf = (page) => page.evaluate(() => (navigator.platform === 'MacIntel' ? 'Meta' : 'Control'));
const blur = (page) => page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());

/** What the selection holds, against the focused pane's page and the rail. */
const held = (page) =>
  page.evaluate(() => {
    const panes = window.__marxyHandle.panes();
    const sel = window.getSelection();
    const range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    const inside = (el) => range !== null && el !== null && el.contains(range.commonAncestorContainer);
    const mounts = panes.panes.map((p) => p.host.querySelector('.marxy-viewer-mount'));
    return {
      inFocused: inside(panes.focused.host.querySelector('.marxy-viewer-mount')),
      outsideOthers: panes.panes.filter((p) => p !== panes.focused).every((p) => range === null || !range.intersectsNode(p.host)),
      text: sel.toString(),
      mounts: mounts.length,
      rail: [...document.querySelectorAll('.marxy-panel, .marxy-drawer')].map((el) => el.textContent.trim()).filter((t) => t.length > 3),
    };
  });

async function selectAllOn(file, ready) {
  await withFrame({ files: FILES, open: [file] }, async (page) => {
    await page.waitForSelector(ready);
    await blur(page);
    await page.keyboard.press(`${await modOf(page)}+a`);
    const got = await held(page);
    assert.ok(got.inFocused, 'the selection lies inside the pane\'s page');
    assert.ok(got.text.trim().length > 0, 'the page has text selected');
    for (const rail of got.rail) assert.ok(!got.text.includes(rail), 'no rail text in the selection');
  });
}

test('Select all on a database page holds the page and not the rail', () => selectAllOn(DB, '.marxy-tbl-grid tbody tr'));
test('Select all on a Word page holds the page and not the rail', () => selectAllOn(DOCX, '.marxy-office .marxy-article h1'));
test('Select all on a plain-text mail page holds the message and not the rail', async () => {
  await selectAllOn(MAIL, '.marxy-viewer-mount');
});

test('Select all in one of two panes selects only that pane', async () => {
  await withFrame({ files: FILES, open: [DB, DOCX] }, async (page) => {
    await page.waitForSelector('.marxy-office .marxy-article h1');
    await blur(page);
    const mod = await modOf(page);
    for (const slot of [0, 1]) {
      await page.evaluate((s) => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[s]), slot);
      await blur(page);
      await page.keyboard.press(`${mod}+a`);
      const got = await held(page);
      assert.equal(got.mounts, 2);
      assert.ok(got.inFocused, `pane ${slot}: the selection is inside its own page`);
      assert.ok(got.outsideOthers, `pane ${slot}: nothing of the other pane is selected`);
    }
  });
});

test('Select all on a Markdown page is left to the page', async () => {
  await withFrame({ files: FILES, open: ['/r/README.md'] }, async (page) => {
    await blur(page);
    await page.keyboard.press(`${await modOf(page)}+a`);
    const viaCommand = await page.evaluate(() => window.__marxyHandle.panes().focused.host.querySelector('.marxy-viewer-mount')?.hidden !== false);
    assert.ok(viaCommand, 'no viewer page here, so the command is not what took the key');
  });
});
