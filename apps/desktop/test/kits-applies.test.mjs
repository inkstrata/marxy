// A kit that cannot act on the focused tab says so, once: its drawer draws one line (what is wrong, and what it does act on)
// with no controls, its command from the palette says the same in a notice and does not open it, and its rail button stays
// in place, marked, with the reason as its tip. Transforms on an image, Export on a page of Marxy, Metadata on a page
// of the app's own, and the same kits on a file they can act on. Playwright WebKit over the memory shell.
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
const FILES = {
  '/r/notes.md': '# Notes\n\nSome words.\n\n## Part\n\nMore.\n',
  '/r/pic.png': readFileSync(join(demo, 'images', 'tidemark-icon.png')),
};

const run = (page, id) => page.evaluate((id) => window.__marxyHandle.commands().find((c) => c.id === id).run({ closePalette() {} }), id);
const noticeTexts = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((e) => e.textContent));
const open = (page, path) => page.evaluate((p) => window.__marxyHandle.open(p), path);
const focused = (page, path) => page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, path);

/** What the drawer shows for `id`: its head, the rows or controls in it, and its one line. */
async function drawn(page, id) {
  await page.evaluate((id) => window.__marxyHandle.frame().left.show(id, undefined, false), id);
  await page.waitForSelector(`.marxy-drawer .marxy-l-body[data-marxy-left="${id}"]`);
  return page.evaluate(() => {
    const body = document.querySelector('.marxy-drawer .marxy-l-body');
    return {
      line: body.querySelector('.marxy-l-empty')?.textContent ?? null,
      rows: body.querySelectorAll('.marxy-l-prow, .marxy-l-sec').length,
      buttons: document.querySelectorAll('.marxy-drawer .marxy-l-hb, .marxy-drawer .marxy-l-top input').length,
    };
  });
}

async function tipOf(page, id) {
  await page.hover(`.marxy-rail .marxy-l-rb[data-marxy-left="${id}"]`);
  await page.waitForFunction(() => !document.querySelector('body > .marxy-l-tip').hidden, null, { timeout: 2000 });
  return page.evaluate(() => document.querySelector('body > .marxy-l-tip .marxy-l-tip-2').textContent);
}

const marked = (page, id) => page.evaluate((id) => document.querySelector(`.marxy-rail .marxy-l-rb[data-marxy-left="${id}"]`)?.classList.contains('marxy-l-rb-off'), id);

test('Transforms on an image draws one line, says it from the palette, and its rail button keeps its place, marked, with the reason as its tip', async () => {
  await withFrame({ files: FILES, open: ['/r/pic.png'] }, async (page) => {
    const want = 'This is an image. Transforms acts on text you can change.';
    const d = await drawn(page, 'transforms');
    assert.equal(d.line, want);
    assert.equal(d.rows, 0, 'no rows');
    assert.equal(d.buttons, 0, 'no controls');
    assert.equal(await marked(page, 'transforms'), true, 'the button is marked');
    assert.equal(await marked(page, 'outline'), false, 'Outline still lists a picture\'s parts');
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="transforms"]').getAttribute('aria-describedby') && document.getElementById(document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="transforms"]').getAttribute('aria-describedby')).textContent), 'This is an image', 'the reason is read with the button');
    const ids = await page.evaluate(() => [...document.querySelectorAll('.marxy-rail .marxy-l-rb')].map((b) => b.dataset.marxyLeft));
    assert.deepEqual(ids.slice(0, 6), ['places', 'metadata', 'outline', 'links', 'search', 'transforms'], 'still in its place');
    assert.equal(await tipOf(page, 'transforms'), 'This is an image');
    // Shut the drawer on another panel: the command says it, and does not show the panel.
    await page.evaluate(() => window.__marxyHandle.frame().left.show('places', undefined, false));
    await run(page, 'left.transforms');
    await page.waitForFunction((t) => [...document.querySelectorAll('.marxy-notice-text')].some((e) => e.textContent === t), want);
    assert.equal(await page.evaluate(() => window.__marxyHandle.frame().left.shown()), 'places', 'the panel did not open');
  });
});

test('the same kit acts again on a file it applies to, and the mark follows the focused tab', async () => {
  await withFrame({ files: FILES, open: ['/r/pic.png'] }, async (page) => {
    assert.equal(await marked(page, 'transforms'), true);
    await open(page, '/r/notes.md');
    await focused(page, '/r/notes.md');
    await page.waitForFunction(() => !document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="transforms"]').classList.contains('marxy-l-rb-off'));
    const d = await drawn(page, 'outline');
    assert.equal(d.line, null, 'no refusal line');
    assert.ok(d.rows > 0, 'its headings are listed');
    assert.equal(await tipOf(page, 'outline'), 'Its headings and parts');
    const before = (await noticeTexts(page)).length;
    await page.evaluate(() => window.__marxyHandle.frame().left.show('places', undefined, false));
    await run(page, 'left.outline');
    await page.waitForFunction(() => window.__marxyHandle.frame().left.shown() === 'outline');
    assert.equal((await noticeTexts(page)).length, before, 'no notice');
  });
});

test('Versions and Metadata, Transforms and Links on a tab they cannot act on say it in the one voice', async () => {
  await withFrame({ files: FILES, open: ['/r/notes.md'] }, async (page, { mod }) => {
    await page.keyboard.press(`${mod}+KeyN`);
    await focused(page, 'untitled');
    // An unsaved document keeps its Versions: the unsaved edits and the Backup section are there.
    const versions = await drawn(page, 'versions');
    assert.equal(versions.line, null, 'Versions is not refused');
    assert.equal(await marked(page, 'versions'), false, 'its button is not dimmed');

    await open(page, 'marxy:tray');
    await focused(page, 'marxy:tray');
    assert.equal((await drawn(page, 'metadata')).line, 'This is a page of Marxy, not a file. Metadata acts on an open file.');
    assert.equal((await drawn(page, 'export')).line, 'This is a page of Marxy, not a file. Export acts on a file, the files ticked in Places, or the tray.');
    assert.equal(await marked(page, 'export'), true);
    assert.match((await drawn(page, 'transforms')).line, /^This is a page of Marxy, not a file\. Transforms acts on text you can change\.$/);
    assert.match((await drawn(page, 'links')).line, /^This is a page of Marxy, not a file\. Links acts on /);

    await open(page, '/r/pic.png');
    await focused(page, '/r/pic.png');
    assert.equal((await drawn(page, 'transforms')).line, 'This is an image. Transforms acts on text you can change.');
    assert.equal((await drawn(page, 'outline')).line, null, 'a picture keeps its Outline');
    assert.match((await drawn(page, 'links')).line, /^This is an image\. Links acts on a file with links in it\.$/);
  });
});
