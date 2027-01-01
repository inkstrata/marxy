// A shell that has no folder for Marxy's own files (a page in a tab, a folder the reader handed over): files open and read as
// anywhere, nothing is asked of the folder or written, and what would need it is not offered, with nothing said about it.
// Then the answers for what reaches past the file on the page (links, other programs, the reader's own commands, a repository,
// the network): each is offered where the record says yes, gone from every place that offers it once the answer turns to no
// while the app runs, and refused if it is pressed where it was drawn before.
// Playwright WebKit over the memory shell, whose record (`shell.can`) says so and whose calls refuse.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeKit, skip, withApp } from './support/kit.mjs';
import { cardText, drawerShows, showCardPanel, showPanel, withFrame } from './support/frame.mjs';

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
  return addsNow(page, app);
};
const addsNow = async (page, app) => {
  await page.click('.marxy-drawer .marxy-l-hb[aria-label^="Open a file"]');
  await app.present('[role="menuitem"]');
  const items = await app.textsOf('[role="menuitem"]');
  await page.keyboard.press('Escape');
  return items.flatMap((t) => /^(?:Open a file…|Add a folder…)/.exec(t) ?? []);
};
const calls = (page, method) => page.evaluate((m) => window.__marxyHandle.shell.calls.filter((c) => c.method === m).map((c) => c.args[0] ?? null), method);

test('without a folder of its own the app opens a file, keeps nothing, offers nothing that would need it, and says nothing', () =>
  withApp({ files, open: [DOC], can: { ownFolder: false, pick: true } }, async (page, app) => {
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
  withApp({ files, open: [DOC], can: { pick: true } }, async (page, app) => {
    assert.deepEqual(await offered(page), OWN);
    assert.ok((await titlesFor(page, app, '>collection')).includes('Edit collection'));
    assert.deepEqual(await libraryAdds(page, app), ['Open a file…', 'Add a folder…']);
    await page.evaluate(() => window.__marxyHandle.shell.allow({ pick: false }));
    assert.deepEqual(await addsNow(page, app), ['Add a folder…'], 'without a picker, only the folder, which says where to add one');
    await page.keyboard.press(`${app.mod}+o`);
    assert.deepEqual(await calls(page, 'openDialog'), [], 'nor is one asked for by its key');
  }));

test('the record is read when it is needed: an answer that turns to no takes its commands away at once', () =>
  withApp({ files, open: [DOC] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.shell.allow({ ownFolder: false }));
    assert.deepEqual(await offered(page), []);
  }));

// ---- what reaches past the file ------------------------------------------------------------------------------------------

const R = '/r';
const PAGE = `${R}/plan.md`;
const BLOB = `${R}/data/blob.bin`;
const WEB = `${R}/notice.html`;
const REACH = {
  [PAGE]: '# The plan\n\nRead [the tables](https://example.org/tides) first.\n\nThen write to [the office](mailto:ada@example.org).\n',
  [BLOB]: new Uint8Array([0x00, 0x9f, 0x92, 0x96, 0x00, 0x01, 0xfe, 0xff, 0x13, 0x37, 0x00, 0x00]),
  [WEB]: '<!doctype html><title>Notice</title><h1>Notice</h1><p><a href="https://example.org/tides">Tides</a></p><img src="https://cdn.example.org/a.png" width="300" height="200" alt="">\n',
};
const COMMAND = '[[command]]\nname = "Wrap at 72"\nrun = ["fold", "-s", "-w", "72"]\n';
/** The desktop app's record, where the browser build's says no. */
const APP = { openFiles: true, reveal: true, runPrograms: true };

const allow = (page, change) => page.evaluate((c) => window.__marxyHandle.shell.allow(c), change);
const asked = (page, method) => page.evaluate((m) => window.__marxyHandle.shell.calls.filter((c) => c.method === m).map((c) => c.args), method);
const refusedCall = (page, call, ...args) =>
  page.evaluate(([call, args]) => window.__marxyHandle.shell[call](...args).then(() => 'done', (e) => e.code), [call, args]);
const open = async (page, path) => {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, path);
};
const MENU = '.marxy-verb-menu';
/** The titles of the menu a right-click on `selector` opens; the menu is closed again. */
const menuOn = async (page, selector) => {
  await page.locator(selector).first().click({ button: 'right' });
  await page.waitForSelector(MENU);
  const titles = await page.$$eval(`${MENU} .marxy-verb-menu-title`, (els) => els.map((e) => e.textContent));
  await page.keyboard.press('Escape');
  await page.waitForFunction((m) => !document.querySelector(m), MENU);
  return titles;
};
const can = (page, id) =>
  page.evaluate(async (id) => {
    const { buildAppContext } = await import('/src/selection/bind.ts');
    const handle = window.__marxyHandle;
    return handle.commands().find((c) => c.id === id).when(buildAppContext(handle));
  }, id);
const notice = (page, words) => page.waitForFunction((w) => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent.includes(w)), words);
const buttons = (page) => page.$$eval('.marxy-fcard-acts button', (bs) => bs.map((b) => b.textContent));
const pasted = (page) => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').map((c) => new TextDecoder().decode(c.args[0][0].bytes)));

test('links: once none may be opened, the menu has the address to copy and no browser, and a click offers the same', () =>
  withFrame({ files: REACH, open: [PAGE] }, async (page) => {
    const link = '.marxy-article a[href^="https:"]';
    assert.ok((await menuOn(page, link)).includes('Open in the browser'));
    await allow(page, { openLinks: false });
    const rows = await menuOn(page, link);
    assert.ok(!rows.includes('Open in the browser') && rows.includes('Copy address'), String(rows));
    assert.equal(await can(page, 'link.open-external'), false);
    for (const [selector, address] of [[link, 'https://example.org/tides'], ['.marxy-article a[href^="mailto:"]', 'mailto:ada@example.org']]) {
      await page.click(selector);
      await notice(page, `nothing was opened · the link goes to ${address}`);
      await page.click('.marxy-notice button:text-is("Copy the address")');
      await page.waitForFunction((a) => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem' && new TextDecoder().decode(c.args[0][0].bytes) === a), address);
      await page.waitForFunction(() => ![...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent.includes('nothing was opened')));
    }
    assert.deepEqual(await pasted(page), ['https://example.org/tides', 'mailto:ada@example.org']);
    assert.deepEqual(await asked(page, 'openExternal'), [], 'the shell was not asked');
    assert.equal(await refusedCall(page, 'openExternal', 'https://example.org/'), 'unsupported');
  }));

test('links in a web page: the Links panel opens one, and offers its address once none may be opened', () =>
  withFrame({ files: REACH, open: [WEB] }, async (page) => {
    await page.waitForSelector('iframe.marxy-sandbox');
    await showCardPanel(page, 'links');
    assert.match(await cardText(page, 'links'), /opens in your browser/);
    await allow(page, { openLinks: false });
    // Drawn while links opened, pressed when they do not.
    await page.click('.marxy-drawer .marxy-link-row');
    await notice(page, 'nothing was opened · the link goes to https://example.org/tides');
    assert.equal(await page.locator('.marxy-notice button:text-is("Copy the address")').count(), 1);
    await showCardPanel(page, 'reading');
    await showCardPanel(page, 'links');
    assert.match(await cardText(page, 'links'), /copy its address/);
    assert.deepEqual(await asked(page, 'openExternal'), []);
  }));

test('other programs: Open goes from the card, the menu and the Line, and Reveal stays until it is refused too', () =>
  withFrame({ files: REACH, open: [BLOB], can: APP }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.deepEqual(await buttons(page), ['Open', 'Reveal', 'Copy path']);
    const named = (rows) => rows.flatMap((t) => /^(?:Open with the system|Reveal)/.exec(t) ?? []);
    assert.deepEqual(named(await menuOn(page, '.marxy-fcard-name')), ['Open with the system', 'Reveal']);
    await allow(page, { openFiles: false });
    // The button drawn before is pressed: refused in words, and the shell is not asked.
    await page.click('.marxy-fcard-acts button:text-is("Open")');
    await notice(page, 'Marxy does not open files in other programs here · blob.bin was not opened');
    assert.deepEqual(await asked(page, 'openInSystem'), []);
    assert.deepEqual(named(await menuOn(page, '.marxy-fcard-name')), ['Reveal']);
    assert.deepEqual([await can(page, 'file.open-in-system'), await can(page, 'file.reveal')], [false, true]);
    await open(page, PAGE);
    await open(page, BLOB);
    await page.waitForSelector('.marxy-fcard');
    assert.deepEqual(await buttons(page), ['Reveal', 'Copy path']);
    await page.click('.marxy-fcard-acts button:text-is("Reveal")');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'openInSystem'));
    assert.deepEqual(await asked(page, 'openInSystem'), [[BLOB, 'reveal']]);
    assert.equal(await refusedCall(page, 'openInSystem', BLOB, 'open'), 'unsupported');
    await allow(page, { reveal: false });
    assert.deepEqual(named(await menuOn(page, '.marxy-fcard-name')), []);
    assert.equal(await refusedCall(page, 'openInSystem', BLOB, 'reveal'), 'unsupported');
  }));

test('programs: the reader’s own commands and the external editor go together, by name and by key', () =>
  withFrame({ files: REACH, open: [PAGE], config: COMMAND, can: APP }, async (page, { mod }) => {
    const mine = '.marxy-drawer [data-marxy-left-row="c:Wrap at 72"]';
    await showPanel(page, 'transforms');
    await drawerShows(page, 'transforms');
    await page.waitForSelector(mine);
    assert.equal(await can(page, 'document.open-in-editor'), true);
    await allow(page, { runPrograms: false });
    assert.equal(await can(page, 'document.open-in-editor'), false);
    await page.keyboard.press(`${mod}+Alt+E`);
    // The row drawn before is pressed: refused in words, and nothing is run.
    await page.click(mine);
    await notice(page, 'Marxy does not start programs here · Wrap at 72 was not run');
    await showPanel(page, 'metadata');
    await showPanel(page, 'transforms');
    await page.waitForSelector('.marxy-drawer [data-marxy-left-row^="t:"]');
    assert.equal(await page.locator(mine).count(), 0);
    assert.ok(!/Your commands/.test(await page.innerText('.marxy-drawer')), 'nor the section');
    assert.deepEqual([await asked(page, 'runCommand'), await asked(page, 'revealInExternalEditor')], [[], []]);
    assert.equal(await refusedCall(page, 'revealInExternalEditor', PAGE, 1), 'unsupported');
  }));

test('history: the Versions panel has no History section once a repository may not be read', () =>
  withFrame({ files: REACH, open: [PAGE] }, async (page) => {
    const sections = () => page.$$eval('.marxy-drawer .marxy-l-sec span', (els) => els.map((e) => e.textContent));
    await showPanel(page, 'versions');
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-sec span')].some((e) => e.textContent === 'History'));
    await allow(page, { readHistory: false });
    const before = (await asked(page, 'historyLog')).length;
    await showPanel(page, 'metadata');
    await showPanel(page, 'versions');
    await page.waitForFunction(() => document.querySelector('.marxy-drawer .marxy-l-body[data-marxy-left="versions"]'));
    assert.ok(!(await sections()).includes('History'), String(await sections()));
    assert.equal((await asked(page, 'historyLog')).length, before, 'git is not asked');
    assert.equal(await refusedCall(page, 'historyLog', PAGE), 'unsupported');
  }));

test('images: a page says its images are not loaded and offers nothing once none may be fetched', () =>
  withFrame({ files: REACH, open: [WEB] }, async (page) => {
    const bar = '.marxy-mail-remote';
    await page.waitForSelector(`${bar} .marxy-btn`);
    await allow(page, { fetchImages: false });
    // The offer drawn before is pressed: refused in words, and the page is drawn again without it.
    await page.click(`${bar} .marxy-btn`);
    await notice(page, 'Marxy does not load images from the network here · nothing was sent');
    await page.waitForFunction((b) => document.querySelector(b) && !document.querySelector(`${b} button`), bar);
    assert.equal(await page.textContent(bar), '1 image from the network is not loaded. ');
    assert.deepEqual(await asked(page, 'fetchRemoteImage'), []);
    assert.equal(await refusedCall(page, 'fetchRemoteImage', 'https://cdn.example.org/a.png'), 'unsupported');
  }));

test('Settings lists what can leave the computer, and not what cannot', () =>
  withFrame({ files: REACH, open: [PAGE], can: { openLinks: false, fetchImages: false } }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.frame().left.toggleExtra('settings'));
    await page.waitForSelector('[data-marxy-privacy="leaves"]', { state: 'attached' });
    assert.deepEqual(await page.$$eval('[data-marxy-leave]', (els) => els.map((e) => e.dataset.marxyLeave)), ['clipboard']);
  }));

// ---- a press on what was drawn before --------------------------------------------------------------------------------------

/** Lists `query` in the Line, turns the answer, and presses Enter on the row that was listed. */
const pressListed = async (page, mod, query, title, change) => {
  await page.keyboard.press(`${mod}+k`);
  await page.waitForSelector('#marxy-palette[open]');
  await page.fill('#marxy-palette .marxy-palette-query', query);
  const row = page.locator('#marxy-palette .marxy-palette-title', { hasText: title }).first();
  await row.waitFor();
  await allow(page, change);
  await row.click();
};

test('a Line row listed before says why it did not run: the picker, a folder, and another program', () =>
  withFrame({ files: REACH, open: [BLOB], can: { ...APP, pick: true } }, async (page, { mod }) => {
    await pressListed(page, mod, '>open file', 'Open file…', { pick: false });
    await notice(page, 'Marxy has no file picker here · Open file did not run');
    await allow(page, { pick: true });
    await pressListed(page, mod, '>add a folder', 'Add a folder to the Library…', { pick: false });
    await notice(page, 'This window has no folder picker');
    await pressListed(page, mod, '>with the system', 'Open the file with the system', { openFiles: false });
    await notice(page, 'Marxy does not open files in other programs here · Open the file with the system did not run');
    await pressListed(page, mod, '>reveal the file', 'Reveal the file in its folder', { reveal: false });
    await notice(page, 'Marxy cannot show a file in its folder here · Reveal the file in its folder did not run');
    assert.deepEqual([await asked(page, 'openDialog'), await asked(page, 'openInSystem')], [[], []]);
  }));

test('the empty window’s Open a file, listed before, says why it did not run', () =>
  withFrame({ files: REACH, open: [], can: { pick: true } }, async (page, { mod }) => {
    await pressListed(page, mod, '', 'Open a file', { pick: false });
    await notice(page, 'Marxy has no file picker here · Open file did not run');
    assert.deepEqual(await asked(page, 'openDialog'), []);
  }));

test('the Library’s Open a file…, drawn before, says why it did not run', () =>
  withFrame({ files: REACH, open: [PAGE], can: { pick: true } }, async (page, { mod }) => {
    await page.keyboard.press(`${mod}+Shift+E`);
    await page.click('.marxy-drawer .marxy-l-hb[aria-label^="Open a file"]');
    const item = page.locator('[role="menuitem"]', { hasText: 'Open a file…' });
    await item.waitFor();
    await allow(page, { pick: false });
    await item.click();
    await notice(page, 'Marxy has no file picker here · Open file did not run');
    assert.deepEqual(await asked(page, 'openDialog'), []);
  }));

const COMMIT = { sha: '0123456789abcdef0123456789abcdef01234567', time: 1767600000, author: 'Ada', subject: 'The first plan' };
const HISTORY = { [PAGE]: { log: { kind: 'commits', commits: [COMMIT], more: false, shallow: false } } };

test('history: a commit listed before says why its version was not opened', () =>
  withFrame({ files: REACH, open: [PAGE], history: HISTORY }, async (page) => {
    await showPanel(page, 'versions');
    const row = page.locator('.marxy-drawer').getByText(COMMIT.subject).first();
    await row.waitFor();
    await allow(page, { readHistory: false });
    await row.click();
    await notice(page, 'Marxy does not read a repository’s history here');
    assert.deepEqual(await asked(page, 'historyRead'), []);
  }));

test('a link the system will not open says why, and offers its address', () =>
  withFrame({ files: REACH, open: [PAGE] }, async (page) => {
    await page.evaluate(() => {
      window.__marxyHandle.shell.openExternal = () => Promise.reject(new Error('no program opens it'));
    });
    await page.click('.marxy-article a[href^="https:"]');
    await notice(page, 'https://example.org/tides could not be opened: no program opens it');
    assert.equal(await page.locator('.marxy-notice button:text-is("Copy the address")').count(), 1);
  }));
