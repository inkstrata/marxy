// A shell that has no folder for Marxy's own files (a page in a tab, a folder the reader handed over): files open and read as
// anywhere, nothing is asked of the folder or written, and what would need it is not offered, with nothing said about it.
// Playwright WebKit over the memory shell, whose record (`shell.can`) says so and whose `configPaths` refuses.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeKit, skip, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(closeKit);

const DOC = '/Users/ada/notes/plan.md';
const files = { [DOC]: '# The plan\n\nOne paragraph.\n' };

/** The commands of Marxy's own files, as the app lists them where they can run. */
const OWN = ['collection.add-folder', 'collection.edit', 'config.edit', 'kind.folder.log', 'kind.show-as.log'];
const offered = (page) =>
  page.evaluate(async (ids) => {
    const { buildAppContext } = await import('/src/selection/bind.ts');
    const handle = window.__marxyHandle;
    const ctx = buildAppContext(handle);
    return handle.commands().filter((c) => ids.includes(c.id) && (c.when(ctx) || c.unavailable?.(ctx))).map((c) => c.id).sort();
  }, OWN);
const titlesFor = async (page, app, query) => {
  await page.keyboard.press(`${app.mod}+k`);
  await app.present('#marxy-palette[open]');
  await page.fill('#marxy-palette .marxy-palette-query', query);
  await app.idle();
  const titles = await app.textsOf('#marxy-palette .marxy-palette-title');
  await page.keyboard.press('Escape');
  await app.absent('#marxy-palette[open]');
  return titles;
};
/** What the Library's + menu offers to open or add. */
const libraryAdds = async (page, app) => {
  await page.keyboard.press(`${app.mod}+Shift+E`);
  await page.click('.marxy-drawer .marxy-l-hb[aria-label^="Open a file"]');
  await app.present('[role="menuitem"]');
  const items = await app.textsOf('[role="menuitem"]');
  await page.keyboard.press('Escape');
  return items.flatMap((t) => /^(?:Open a file…|Add a folder…)/.exec(t) ?? []);
};
const calls = (page, method) => page.evaluate((m) => window.__marxyHandle.shell.calls.filter((c) => c.method === m).map((c) => c.args[0] ?? null), method);

test('without a folder of its own the app opens a file, keeps nothing, offers nothing that would need it, and says nothing', () =>
  withApp({ files, open: [DOC], can: { ownFolder: false } }, async (page, app) => {
    assert.equal(await page.evaluate(() => document.querySelector('#doc h1').textContent), 'The plan');
    assert.deepEqual(await offered(page), []);
    assert.ok(!(await titlesFor(page, app, '>collection')).some((t) => /collection/i.test(t)), 'the Line does not name them');
    assert.deepEqual(await libraryAdds(page, app), ['Open a file…'], 'nor does the Library');
    // The reader changes what the app keeps where it can: the text size, and the frame.
    await page.keyboard.press(`${app.mod}+=`);
    await page.evaluate(() => window.__marxyHandle.quit?.());
    await app.idle(60);
    assert.deepEqual(await calls(page, 'configPaths'), [], 'the shell is not asked for a folder it said it has not');
    assert.deepEqual(await calls(page, 'writeFileAtomic'), [], 'nothing is written');
    assert.deepEqual(await app.textsOf('#marxy-notices .marxy-notice-text'), [], 'and no notice says that it was not');
  }));

test('with one, the same commands are offered', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    assert.deepEqual(await offered(page), OWN);
    assert.ok((await titlesFor(page, app, '>collection')).includes('Edit collection'));
    assert.deepEqual(await libraryAdds(page, app), ['Open a file…', 'Add a folder…']);
  }));

test('the record is read when it is needed: an answer that turns to no takes its commands away at once', () =>
  withApp({ files, open: [DOC] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.shell.allow({ ownFolder: false }));
    assert.deepEqual(await offered(page), []);
  }));
