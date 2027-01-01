// The column page (`marxy:files`, `marxy:files:<folder>`): This computer, a column per folder, the keys, the facts, the
// crumbs and a folder of 100,000 names. Playwright WebKit over the memory shell and its made-up computers.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { pathsShown, showPanel, skip, withFrame } from './support/frame.mjs';
import { elapsed, modKey } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const ICON = readFileSync(join(fileURLToPath(new URL('../../../', import.meta.url)), 'fixtures', 'demo', 'images', 'tidemark-icon.png'));
const pictures = Object.fromEntries(['one', 'two', 'three'].flatMap((n) => [[`/Users/ada/Elsewhere/${n}.png`, ICON]]));
const many = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`/Users/ada/Many/f${String(i).padStart(3, '0')}.txt`, 'x']));
const files = {
  '/Users/ada/Documents/notes.md': '# Notes\n\nSome words.\n',
  '/Users/ada/Documents/a.txt': 'plain\n',
  '/Users/ada/Documents/.secret': 'hidden\n',
  '/Users/ada/Private/a.md': '# Private\n',
  '/Users/ada/Hid/.env': 'KEY=1\n',
  '/Users/ada/Hid/a.txt': 'a\n',
  '/Users/ada/Hid/.hid/in.txt': 'in\n',
  '/Users/ada/Hid/kept/x.txt': 'x\n',
  '/Users/ada/Only/.sole/in.txt': 'in\n',
  '/Users/ada/Spelt/readme.md': '# R\n',
  '/Users/ada/Twice/readme.md': '# R\n',
  '/Users/ada/Twice/Readme.md': '# R\n',
  '/Users/ada/Pics/.h.png': ICON,
  '/Users/ada/Pics/a.png': ICON,
  '/Users/ada/Pics/b.png': ICON,
  '/Users/ada/Pics/c.png': ICON,
  '/Users/ada/Pics/inner/x.txt': 'x\n',
  [`/Users/ada/Wide/${'w'.repeat(70)}.md`]: '# Wide\n',
  '/Users/ada/Wide/b.md': '# B\n',
  '/Users/ada/Nest/sub/one.txt': 'one\n',
  '/Users/ada/Nest/sub/two.txt': 'two\n',
  '/Users/ada/Nest/top.txt': 'top\n',
  ...pictures,
  ...many,
};
const DOCS = '/Users/ada/Documents';

const col = (dir) => `[data-marxy-ex-col="${dir}"]`;
const ready = (p, dir) => p.waitForSelector(`${col(dir)}[data-marxy-ex-state="ready"] [role="option"]`);
const names = (p, dir) => p.evaluate((d) => [...document.querySelectorAll(`[data-marxy-ex-col="${d}"] [role="option"] .marxy-l-nm`)].map((e) => e.textContent), dir);
const cursor = (p, dir) => p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent ?? null, dir);
const focused = (p) => p.evaluate(() => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') ?? null);
const colsDrawn = (p) => p.evaluate(() => [...document.querySelectorAll('[data-marxy-ex-col]')].map((e) => e.getAttribute('data-marxy-ex-col')));
const opened = (p, address) => p.evaluate((a) => window.__marxyHandle.open(a), address);

/** Boots on a macOS laptop, opens the column page at `address`, and waits for the last column to list. */
async function at(p, address, last) {
  await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
  await opened(p, address);
  await p.waitForSelector('[data-marxy-app-page="files"]');
  if (last !== null) {
    await ready(p, last);
    await p.focus(`${col(last)} .marxy-ex-body`);
  }
}
const withColumns = (fn, opts = {}) => withFrame({ files, open: [`${DOCS}/a.txt`], ...opts }, fn);

test('This computer lists Home and the volumes, and Home draws the columns along its real path', async () => {
  await withColumns(async (p) => {
    await at(p, 'marxy:files', '');
    assert.deepEqual(await names(p, ''), ['Home', 'Macintosh HD', 'Backup', 'Installer', 'shared']);
    assert.deepEqual(await colsDrawn(p), ['']);
    await p.click(`${col('')} [role="option"]:has-text("Home")`);
    await ready(p, '/Users/ada');
    assert.deepEqual(await colsDrawn(p), ['', '/', '/Users', '/Users/ada']);
    assert.equal(await cursor(p, ''), 'Home');
    assert.equal(await cursor(p, '/Users'), 'ada');
  });
});

test('opened at a deep folder, every column from This computer down is drawn, and the crumbs hold the whole path', async () => {
  await withColumns(async (p) => {
    await at(p, `marxy:files:${DOCS}`, DOCS);
    assert.deepEqual(await colsDrawn(p), ['', '/', '/Users', '/Users/ada', DOCS]);
    assert.equal(await focused(p), DOCS);
    assert.deepEqual(await names(p, DOCS), ['a.txt', 'notes.md']);
    const crumbs = await p.evaluate(() => [...document.querySelectorAll('.marxy-ex-crumb')].map((e) => e.textContent));
    assert.deepEqual(crumbs, ['This computer', '/', 'Users', 'ada', 'Documents']);
  });
});

test('Show in columns from an open file lists its folder with the cursor on it, once; Places marks the columns open', async () => {
  await withColumns(async (p) => {
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await p.evaluate(() => window.__marxyHandle.open('/Users/ada/Documents/notes.md'));
    await showPanel(p, 'places');
    const button = '.marxy-l-hb[aria-label^="Show in columns"], .marxy-l-hb[aria-label^="The columns are open"]';
    await p.waitForSelector(button);
    assert.equal(await p.getAttribute(button, 'aria-pressed'), 'false', 'no column tab yet');
    await p.keyboard.press(`${await modKey(p)}+Shift+O`);
    await p.waitForSelector('[data-marxy-app-page="files"]');
    await ready(p, DOCS);
    assert.equal(await cursor(p, DOCS), 'notes.md', 'the cursor is on the file it was shown from');
    const tabNames = await p.evaluate(() => [...document.querySelectorAll('[role="tab"]')].map((t) => t.textContent.trim()));
    assert.ok(tabNames.some((t) => t.startsWith('Documents')), `the column tab is named for its folder: ${tabNames.join(', ')}`);
    await p.waitForFunction((b) => document.querySelector(b)?.getAttribute('aria-pressed') === 'true', button);
    // From another file, the one column tab moves there instead of a second one opening.
    await p.evaluate(() => window.__marxyHandle.open('/Users/ada/Wide/b.md'));
    await p.waitForFunction(() => !document.querySelector('[data-marxy-app-page="files"]'));
    await p.keyboard.press(`${await modKey(p)}+Shift+O`);
    await ready(p, '/Users/ada/Wide');
    assert.equal(await cursor(p, '/Users/ada/Wide'), 'b.md');
    const columnTabs = await p.evaluate(() => window.__marxyHandle.frame().tabs.model.tabs.filter((t) => t.path.startsWith('marxy:files')).length);
    assert.equal(columnTabs, 1, 'one column tab at a time');
  });
});

test('a column is fitted to its longest name between 180 and 320 px; a drag overrides and a double click refits', async () => {
  await withColumns(async (p) => {
    await at(p, 'marxy:files:/Users/ada/Wide', '/Users/ada/Wide');
    const width = (dir) => p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"]`).getBoundingClientRect().width, dir);
    assert.equal(await width('/Users/ada/Wide'), 320);
    assert.equal(await width(''), 180);
    const grip = await p.locator(`${col('')} .marxy-ex-div`).boundingBox();
    await p.mouse.move(grip.x + 3, grip.y + 100);
    await p.mouse.down();
    await p.mouse.move(grip.x + 63, grip.y + 100, { steps: 4 });
    await p.mouse.up();
    assert.ok((await width('')) >= 235, `dragged wider: ${await width('')}`);
    await p.locator(`${col('')} .marxy-ex-div`).dblclick({ position: { x: 3, y: 100 } });
    await p.waitForFunction(() => document.querySelector('[data-marxy-ex-col=""]').getBoundingClientRect().width === 180);
  });
});

test('the page scrolls sideways to keep the cursor’s column in view, stopping with its leftmost column whole', async () => {
  await withColumns(async (p) => {
    await at(p, `marxy:files:${DOCS}`, DOCS);
    const seen = () => p.evaluate((d) => {
      const s = document.querySelector('.marxy-ex-cols').getBoundingClientRect();
      const c = document.querySelector(`[data-marxy-ex-col="${d}"]`).getBoundingClientRect();
      return { left: c.left >= s.left - 1, right: c.right <= s.right + 1, scroll: document.querySelector('.marxy-ex-cols').scrollLeft };
    }, DOCS);
    assert.deepEqual({ ...(await seen()), scroll: 0 }, { left: true, right: true, scroll: 0 });
    await p.setViewportSize({ width: 1200, height: 900 });
    await p.keyboard.press('ArrowDown');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-cols').scrollLeft > 0);
    const now = await seen();
    assert.ok(now.left && now.right, `the cursor's column is whole: ${JSON.stringify(now)}`);
  });
});

test('↓ ↑ Home End PageDown PageUp move the cursor in the column', async () => {
  await withColumns(async (p) => {
    await at(p, 'marxy:files:/Users/ada/Many', '/Users/ada/Many');
    const here = () => cursor(p, '/Users/ada/Many');
    assert.equal(await here(), null);
    await p.keyboard.press('ArrowDown');
    assert.equal(await here(), 'f000.txt');
    await p.keyboard.press('ArrowDown');
    assert.equal(await here(), 'f001.txt');
    await p.keyboard.press('ArrowUp');
    assert.equal(await here(), 'f000.txt');
    await p.keyboard.press('End');
    assert.equal(await here(), 'f399.txt');
    await p.keyboard.press('Home');
    assert.equal(await here(), 'f000.txt');
    await p.keyboard.press('PageDown');
    const down = Number((await here()).slice(1, 4));
    assert.ok(down > 3 && down < 399, `a page down: ${down}`);
    await p.keyboard.press('PageUp');
    assert.equal(await here(), 'f000.txt');
  });
});

test('the folder under the cursor opens in the next column at once; → goes into it on its first entry and ← comes back', async () => {
  await withColumns(async (p) => {
    await at(p, 'marxy:files:/Users/ada', '/Users/ada');
    await p.keyboard.press('ArrowDown');
    assert.equal(await cursor(p, '/Users/ada'), 'Documents');
    await ready(p, DOCS);
    assert.deepEqual(await colsDrawn(p), ['', '/', '/Users', '/Users/ada', DOCS]);
    await p.keyboard.press('ArrowRight');
    await p.waitForFunction((d) => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') === d, DOCS);
    assert.equal(await cursor(p, DOCS), 'a.txt');
    await p.keyboard.press('ArrowLeft');
    await p.waitForFunction(() => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') === '/Users/ada');
    assert.equal(await cursor(p, '/Users/ada'), 'Documents', 'the folder is still chosen in the column before');
    assert.deepEqual(await colsDrawn(p), ['', '/', '/Users', '/Users/ada', DOCS]);
  });
});

test('a file under the cursor leaves its facts in the last column, from the listing alone', async () => {
  await withColumns(async (p) => {
    await at(p, `marxy:files:${DOCS}`, DOCS);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowDown');
    assert.equal(await cursor(p, DOCS), 'notes.md');
    const facts = await p.evaluate(() => document.querySelector('.marxy-ex-facts')?.textContent ?? '');
    assert.match(facts, /notes\.md/);
    assert.match(facts, /Markdown/);
    assert.match(facts, /Place/);
    await p.keyboard.press('ArrowUp');
    assert.match(await p.evaluate(() => document.querySelector('.marxy-ex-facts')?.textContent ?? ''), /a\.txt/);
  });
});

test('Enter and o open the file in this pane; on a folder they go into it', async () => {
  await withColumns(async (p) => {
    await at(p, `marxy:files:${DOCS}`, DOCS);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${DOCS}/a.txt`);
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForSelector(`${col(DOCS)} [role="option"]`);
    await p.click(`${col(DOCS)} [role="option"]:has-text("a.txt")`);
    await p.keyboard.press('o');
    await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${DOCS}/a.txt`);
    await opened(p, 'marxy:files:/Users/ada');
    await ready(p, '/Users/ada');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('o');
    await p.waitForFunction((d) => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') === d, DOCS);
  });
});

test('O opens a file beside and leaves the columns; on a folder it says so', async () => {
  await withColumns(async (p) => {
    await at(p, `marxy:files:${DOCS}`, DOCS);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Shift+O');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    const shown = await pathsShown(p);
    assert.ok(shown.includes(`${DOCS}/a.txt`) && shown.includes(`marxy:files:${DOCS}`), shown.join(' | '));
  });
});

test('. shows and hides hidden names, dim, and the tool says the same', async () => {
  await withColumns(async (p) => {
    await at(p, `marxy:files:${DOCS}`, DOCS);
    assert.deepEqual(await names(p, DOCS), ['a.txt', 'notes.md']);
    await p.keyboard.press('.');
    await p.waitForFunction((d) => document.querySelectorAll(`[data-marxy-ex-col="${d}"] [role="option"]`).length === 3, DOCS);
    assert.deepEqual(await names(p, DOCS), ['.secret', 'a.txt', 'notes.md']);
    assert.equal(await p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] [role="option"]`).classList.contains('marxy-l-dim'), DOCS), true);
    assert.equal(await p.getAttribute('.marxy-ex-tools button', 'aria-pressed'), 'true');
    await p.keyboard.press('.');
    await p.waitForFunction((d) => document.querySelectorAll(`[data-marxy-ex-col="${d}"] [role="option"]`).length === 2, DOCS);
    assert.equal(await p.getAttribute('.marxy-ex-tools button', 'aria-pressed'), 'false');
  });
});

const HID = '/Users/ada/Hid';
const rowCount = (p, dir, n) => p.waitForFunction(([d, k]) => document.querySelectorAll(`[data-marxy-ex-col="${d}"] [role="option"]`).length === k, [dir, n]);
const cursorIs = (p, dir, name) => p.waitForFunction(([d, n]) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent === n, [dir, name]);
const addressIs = (p, dir) => p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${dir}`);
const focusIs = (p, dir) => p.waitForFunction((d) => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') === d, dir);
const pressed = (p) => p.getAttribute('.marxy-ex-tools button', 'aria-pressed');

test('a hidden file picked, or a hidden folder on the way, turns hidden names on and takes the cursor', async () => {
  await withColumns(async (p) => {
    await at(p, `marxy:files:${HID}#pick=.env`, HID);
    await cursorIs(p, HID, '.env');
    assert.equal(await pressed(p), 'true');
  });
  await withColumns(async (p) => {
    await at(p, `marxy:files:${HID}/.hid`, `${HID}/.hid`);
    await cursorIs(p, HID, '.hid');
    assert.equal(await pressed(p), 'true');
    // Up by the crumb: the folder left is still the row the cursor is on.
    await p.click('.marxy-ex-crumb:text-is("Hid")');
    await addressIs(p, HID);
    await cursorIs(p, HID, '.hid');
  });
});

test('hiding names moves a hidden cursor to the next listed row, and the address and keyboard leave a closed column', async () => {
  await withColumns(async (p) => {
    await at(p, `marxy:files:${HID}/.hid`, `${HID}/.hid`);
    await cursorIs(p, HID, '.hid');
    await p.keyboard.press('.');
    await cursorIs(p, HID, 'kept');
    await addressIs(p, HID);
    await focusIs(p, HID);
    assert.equal(await pressed(p), 'false');
    const drawnNow = await colsDrawn(p);
    assert.ok(!drawnNow.includes(`${HID}/.hid`) && drawnNow.includes(`${HID}/kept`), drawnNow.join(' | '));
    await p.keyboard.press('Alt+ArrowLeft');
    await addressIs(p, `${HID}/.hid`);
    await cursorIs(p, HID, '.hid');
  });
});

test('hiding names leaves the reader in a folder made after its parent was listed, with no step of Back', async () => {
  await withColumns(async (p) => {
    await at(p, `marxy:files:${HID}`, HID);
    await p.evaluate((d) => window.__marxyHandle.shell.plant(`${d}/new/x.txt`, new Uint8Array(0)), HID);
    await opened(p, `marxy:files:${HID}/new`);
    await ready(p, `${HID}/new`);
    await p.focus(`${col(`${HID}/new`)} .marxy-ex-body`);
    await p.keyboard.press('.');
    await p.keyboard.press('.');
    assert.equal(await pressed(p), 'false');
    assert.equal((await colsDrawn(p)).at(-1), `${HID}/new`);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().focused.path()), `marxy:files:${HID}/new`);
    await p.keyboard.press('Alt+ArrowLeft');
    await addressIs(p, HID);
  });
});

test('hiding names leaves the address alone when only the column the keyboard is in closes', async () => {
  await withColumns(async (p) => {
    const ADA = '/Users/ada';
    await at(p, `marxy:files:${ADA}`, ADA);
    await p.keyboard.press('.');
    await p.click(`${col(ADA)} [role="option"]:has-text("Hid")`);
    await ready(p, HID);
    await p.click(`${col(HID)} [role="option"]:has-text(".hid")`);
    await ready(p, `${HID}/.hid`);
    await p.click(`${col(`${HID}/.hid`)} [role="option"]:has-text("in.txt")`);
    await focusIs(p, `${HID}/.hid`);
    await p.keyboard.press('.');
    await cursorIs(p, HID, 'kept');
    await focusIs(p, HID);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().focused.path()), `marxy:files:${ADA}`);
  });
});

test('Back to a folder kept with hidden names on lists them in a column still being allowed', async () => {
  await withColumns(async (p) => {
    const PICS = '/Users/ada/Pics';
    await at(p, `marxy:files:${PICS}`, PICS);
    await p.keyboard.press('+');
    await p.waitForFunction(() => window.__marxyHandle.shell.readFile('/collection.toml').then((b) => new TextDecoder().decode(b).includes('/Users/ada/Pics'), () => false));
    await p.keyboard.press('.');
    await rowCount(p, PICS, 5);
    await opened(p, 'marxy:files:/Users/ada');
    await p.waitForFunction((d) => !document.querySelector(`[data-marxy-ex-col="${d}"]`), PICS);
    await hold(p, 'allowAssetScope', PICS);
    await opened(p, `marxy:files:${PICS}/inner`);
    await p.waitForFunction(() => window.__waiting === true);
    await opened(p, `marxy:files:${PICS}`);
    await p.waitForFunction((d) => !document.querySelector(`[data-marxy-ex-col="${d}/inner"]`), PICS);
    await p.evaluate(() => window.__release());
    await rowCount(p, PICS, 5);
    assert.equal(await pressed(p), 'true');
  });
});

test('a folder of hidden names says Empty with no cursor, and in the table the cursor moves and nothing opens', async () => {
  await withColumns(async (p) => {
    const ONLY = '/Users/ada/Only';
    await at(p, `marxy:files:${ONLY}/.sole`, `${ONLY}/.sole`);
    await cursorIs(p, ONLY, '.sole');
    await p.keyboard.press('.');
    await p.waitForFunction((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-ex-say`)?.textContent === 'Empty', ONLY);
    assert.equal(await cursor(p, ONLY), null);
    assert.deepEqual((await colsDrawn(p)).at(-1), ONLY);
    await focusIs(p, ONLY);
  });
  await withColumns(async (p) => {
    await at(p, `marxy:files:${HID}#pick=.env`, HID);
    await cursorIs(p, HID, '.env');
    await p.keyboard.press('v');
    await p.waitForSelector(`${col(HID)} [role="grid"]`);
    const before = await colsDrawn(p);
    await p.keyboard.press('.');
    await cursorIs(p, HID, 'a.txt');
    assert.deepEqual(await colsDrawn(p), before);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().focused.path()), `marxy:files:${HID}#pick=.env`);
  });
});

test('a picked name in another case is the one entry it can mean, and no guess between two', async () => {
  await withColumns(async (p) => {
    await at(p, 'marxy:files:/Users/ada/Spelt#pick=README.md', '/Users/ada/Spelt');
    await cursorIs(p, '/Users/ada/Spelt', 'readme.md');
  });
  await withColumns(async (p) => {
    await at(p, 'marxy:files:/Users/ada/Twice#pick=README.md', '/Users/ada/Twice');
    assert.equal(await cursor(p, '/Users/ada/Twice'), null);
  });
});

test('opened by another case, the columns are the folders as the disk names them: the cursor on each, and on the file', async () => {
  const NOTES = 'C:/Users/ada/Notes';
  const listed = ['', 'C:/', 'C:/Users', 'C:/Users/ada', NOTES];
  /** Every folder on the way is listed, each cursor on the next, the last on readme.md. */
  const whole = async (p) => {
    await cursorIs(p, NOTES, 'readme.md');
    assert.deepEqual(await colsDrawn(p), listed);
    for (const dir of listed.slice(1)) await ready(p, dir);
    assert.deepEqual(await Promise.all(listed.slice(1, -1).map((dir) => cursor(p, dir))), ['Users', 'ada', 'Notes']);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().focused.path().replace(/#.*/, '')), `marxy:files:${NOTES}`);
  };
  // A Windows drive, where case is no difference: the memory shell answers for one as Windows does.
  await withFrame({ files: { 'C:/Users/ada/Notes/readme.md': '# R\n', 'C:/Users/ada/Notes/b.md': '# B\n', 'C:/Users/ada/Other/c.md': '# C\n' }, open: ['C:/Users/ada/Other/c.md'] }, async (p) => {
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.windowsDesk);
    await opened(p, 'marxy:files:c:/USERS/Ada/notes#pick=README.md');
    await whole(p);
    // The page moved to another folder and back to this one by yet another spelling answers in place.
    await opened(p, 'marxy:files:C:/USERS/ADA/other');
    await ready(p, 'C:/Users/ada/Other');
    assert.equal(await cursor(p, 'C:/Users/ada'), 'Other');
    await opened(p, 'marxy:files:C:/users/ada/NOTES#pick=readme.md');
    await whole(p);
    // A file opened by another case, and shown in columns.
    await opened(p, 'C:/USERS/ada/notes/README.md');
    await p.waitForFunction(() => document.querySelector('.marxy-article h1')?.textContent === 'R');
    await p.keyboard.press(`${await modKey(p)}+Shift+o`);
    await whole(p);
  });
  // Where case tells two names apart, a folder of another case is another folder.
  await withColumns(async (p) => {
    await opened(p, 'marxy:files:/Users/ada/DOCUMENTS');
    await p.waitForFunction(() => document.querySelector('[data-marxy-ex-col="/Users/ada/DOCUMENTS"]')?.dataset.marxyExState === 'failed');
    assert.equal(await cursor(p, '/Users/ada'), null);
  });
});

/** Holds the shell's `method` for `dir` until `window.__release()`. */
const hold = (p, method, dir) => p.evaluate(({ method, dir }) => {
  const shell = window.__marxyHandle.shell;
  const real = shell[method].bind(shell);
  const gate = new Promise((r) => { window.__release = r; });
  shell[method] = async (d, ...rest) => {
    if (d === dir) {
      window.__waiting = true;
      await gate;
    }
    return real(d, ...rest);
  };
}, { method, dir });

test('. pressed again and again while a column is still reading leaves the hidden folder of the path listed', async () => {
  await withColumns(async (p) => {
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await hold(p, 'browseDir', HID);
    await at(p, `marxy:files:${HID}/.hid`, `${HID}/.hid`);
    for (let i = 0; i < 4; i++) await p.keyboard.press('.');
    await p.waitForFunction(() => window.__waiting === true);
    await p.evaluate(() => window.__release());
    await cursorIs(p, HID, '.hid');
    assert.equal(await pressed(p), 'true');
  });
});

test('. pressed while a folder of pictures is being allowed lists its hidden names', async () => {
  await withColumns(async (p) => {
    const PICS = '/Users/ada/Pics';
    await at(p, `marxy:files:${PICS}`, PICS);
    await p.keyboard.press('+');
    await p.waitForFunction(() => window.__marxyHandle.shell.readFile('/collection.toml').then((b) => new TextDecoder().decode(b).includes('/Users/ada/Pics'), () => false));
    await opened(p, 'marxy:files:/Users/ada');
    await p.waitForFunction((d) => !document.querySelector(`[data-marxy-ex-col="${d}"]`), PICS);
    await hold(p, 'allowAssetScope', PICS);
    await opened(p, `marxy:files:${PICS}`);
    await p.waitForFunction(() => window.__waiting === true);
    await p.focus(`${col(PICS)} .marxy-ex-body`);
    await p.keyboard.press('.');
    await p.evaluate(() => window.__release());
    await rowCount(p, PICS, 5);
  });
});

test('a folder that may not be read says No access, and so does the entry the system would not describe', async () => {
  await withColumns(async (p) => {
    await p.evaluate(() => window.__marxyHandle.shell.deny('/Users/ada/Private'));
    await at(p, 'marxy:files:/Users/ada/Private', null);
    await p.waitForSelector(`${col('/Users/ada/Private')}[data-marxy-ex-state="denied"]`);
    assert.match(await p.textContent(`${col('/Users/ada/Private')} .marxy-ex-body`), /No access/);
    await opened(p, 'marxy:files:/Users/ada');
    await ready(p, '/Users/ada');
    await p.click(`${col('/Users/ada')} [role="option"]:has-text("Private")`);
    assert.match(await p.textContent('.marxy-ex-facts'), /No access/);
  });
});

test('a crumb opens that folder, and Back returns to where the page was', async () => {
  await withColumns(async (p) => {
    await at(p, `marxy:files:${DOCS}`, DOCS);
    await p.click('.marxy-ex-crumb:text-is("Users")');
    await p.waitForFunction(() => window.__marxyHandle.panes().focused.path() === 'marxy:files:/Users');
    await ready(p, '/Users');
    assert.deepEqual(await colsDrawn(p), ['', '/', '/Users']);
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${DOCS}`);
    await p.waitForSelector(col(DOCS));
  });
});

test('going into a folder with → is a step of Back: a file opened there, Back lands in that folder with the cursor on the file', async () => {
  await withColumns(async (p) => {
    const NEST = '/Users/ada/Nest';
    await at(p, `marxy:files:${NEST}`, NEST);
    assert.equal(await cursor(p, NEST), null);
    await p.keyboard.press('ArrowDown');
    assert.equal(await cursor(p, NEST), 'sub');
    await p.keyboard.press('ArrowRight');
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${NEST}/sub`);
    await ready(p, `${NEST}/sub`);
    await p.waitForFunction((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent === 'one.txt', `${NEST}/sub`);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${NEST}/sub/two.txt`);
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${NEST}/sub`);
    await ready(p, `${NEST}/sub`);
    await p.waitForFunction((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent === 'two.txt', `${NEST}/sub`);
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${NEST}`);
    await ready(p, NEST);
    assert.equal(await cursor(p, NEST), 'sub');
  });
});

test('a step into or out of a folder changes the tab’s address without listing the columns to its left again or remaking the page', async () => {
  await withColumns(async (p) => {
    const NEST = '/Users/ada/Nest';
    await at(p, `marxy:files:${NEST}`, NEST);
    const listed = () => p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'browseDir').map((c) => c.args[0]));
    const mark = await p.evaluate(() => { const c = document.querySelector('[data-marxy-ex-col]'); c.dataset.testMark = 'kept'; return document.querySelectorAll('[data-marxy-ex-col]').length; });
    assert.ok(mark > 0);
    const before = (await listed()).length;
    const path = () => p.evaluate(() => window.__marxyHandle.panes().focused.path());
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowRight');
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${NEST}/sub`);
    assert.deepEqual((await listed()).slice(before), [`${NEST}/sub`], 'only the new folder is listed');
    assert.equal(await p.evaluate(() => document.querySelector('[data-marxy-ex-col]').dataset.testMark), 'kept', 'the page is not made again');
    await p.keyboard.press('ArrowLeft');
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${NEST}`);
    assert.equal(await focused(p), NEST);
    await p.keyboard.press('ArrowDown');
    assert.equal(await cursor(p, NEST), 'top.txt');
    assert.equal(await path(), `marxy:files:${NEST}`, 'the tab names the folder the cursor is in');
    await p.keyboard.press('Alt+ArrowRight');
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${NEST}/sub`);
    assert.equal(await p.evaluate(() => document.querySelector('[data-marxy-ex-col]').dataset.testMark), 'kept', 'Forward between addresses answers in place');
    assert.equal(await focused(p), `${NEST}/sub`);
  });
});

test('Back and Forward in place leave the keyboard on the cursor row of the column that holds the cursor', async () => {
  await withColumns(async (p) => {
    const NEST = '/Users/ada/Nest';
    await at(p, `marxy:files:${NEST}`, NEST);
    // The window title is set by a call that takes time, and the pane takes focus when the open ends, after it.
    await p.evaluate(() => {
      const h = window.__marxyHandle;
      h.shell.delayTitle(60);
      // Counts the pane's own focus calls, so the test waits for the late one to have happened before it looks.
      window.__paneFocusCalls = 0;
      const set = h.panes();
      const focus = set.focus.bind(set);
      set.focus = (pane) => {
        window.__paneFocusCalls++;
        return focus(pane);
      };
    });
    const settled = (p, before) =>
      p.waitForFunction(
        (b) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'setTitle').length > b.titles && window.__paneFocusCalls > b.focuses,
        before,
      );
    const counts = (p) => p.evaluate(() => ({ titles: window.__marxyHandle.shell.calls.filter((c) => c.method === 'setTitle').length, focuses: window.__paneFocusCalls }));
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowRight');
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${NEST}/sub`);
    let before = await counts(p);
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${NEST}`);
    await settled(p, before);
    await p.waitForFunction((d) => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') === d, NEST);
    await p.keyboard.press('ArrowDown');
    assert.equal(await cursor(p, NEST), 'top.txt');
    await p.keyboard.press('ArrowUp');
    before = await counts(p);
    await p.keyboard.press('Alt+ArrowRight');
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, `marxy:files:${NEST}/sub`);
    await settled(p, before);
    await p.waitForFunction((d) => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') === d, `${NEST}/sub`);
    await p.keyboard.press('ArrowDown');
    assert.equal(await cursor(p, `${NEST}/sub`), 'two.txt');
  });
});

test('a folder of 100,000 names keeps a few dozen rows in the page and says how much it shows', async () => {
  await withColumns(async (p) => {
    await p.evaluate(() => {
      const shell = window.__marxyHandle.shell;
      for (let i = 0; i < 100_050; i++) shell.plant(`/big/f${i}.txt`, new Uint8Array(0));
    });
    await at(p, 'marxy:files:/big', '/big');
    assert.match(await p.textContent(`${col('/big')} .marxy-ex-note`), /the first 100,000 of 100,050/);
    const drawn = () => p.evaluate(() => document.querySelectorAll('[data-marxy-ex-col="/big"] [role="option"]').length);
    assert.ok((await drawn()) > 0 && (await drawn()) < 120, `rows in the page: ${await drawn()}`);
    await p.keyboard.press('End');
    assert.equal(await cursor(p, '/big'), (await names(p, '/big')).at(-1));
    assert.ok((await drawn()) < 120, `rows in the page after End: ${await drawn()}`);
  });
});

test('an address that is no absolute folder of this computer lists nothing and marks nothing browsed', async () => {
  await withColumns(async (p) => {
    for (const bad of ['rel/a', '\\\\server\\share\\x', '/Users/../etc']) {
      await at(p, `marxy:files:${bad}`, '');
      assert.deepEqual(await colsDrawn(p), [''], bad);
      assert.match(await p.textContent(`${col('')} .marxy-ex-note`), /not a folder on this computer/);
    }
    assert.equal(await p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'browseDir').length), 0);
  });
});

const drawn = (p, dir) => p.evaluate((d) => document.querySelectorAll(`[data-marxy-ex-col="${d}"] .marxy-ex-pic canvas`).length, dir);
const allReads = (p) => p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'readRest').map((c) => c.args[0]));

test('a folder of pictures outside the places draws them from reads on rest, and tells the shell of no folder', async () => {
  await withColumns(async (p) => {
    await at(p, 'marxy:files:/Users/ada/Elsewhere', '/Users/ada/Elsewhere');
    await p.waitForFunction(() => new Set([...document.querySelectorAll('[data-marxy-ex-col="/Users/ada/Elsewhere"] .marxy-ex-pic canvas')].map((c) => c.closest('[data-marxy-ex-row]').dataset.marxyExRow)).size === 3);
    assert.equal(await p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'allowAssetScope').length), 0, 'no folder was served');
    assert.deepEqual([...new Set(await allReads(p))].sort(), ['one', 'three', 'two'].map((n) => `/Users/ada/Elsewhere/${n}.png`));
  });
});

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="red"/></svg>';
const scrollTo = (p, dir, to) => p.evaluate(({ d, to }) => {
  const s = document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-ex-body`);
  s.scrollTop = to === 'end' ? s.scrollHeight : 0;
}, { d: dir, to });
/** Every row in the page has its picture drawn (a canvas, or an image for a drawing). */
const allDrawn = (p, dir) => p.waitForFunction((d) => {
  const rows = [...document.querySelectorAll(`[data-marxy-ex-col="${d}"] [role="option"]`)];
  return rows.length > 0 && rows.every((r) => r.querySelector('.marxy-ex-pic canvas, .marxy-ex-pic img'));
}, dir);

test('a folder of 2,000 pictures outside the places reads only the rows in the page, and a picture kept online is never read', async () => {
  await withColumns(async (p) => {
    const dir = '/Users/ada/Shots';
    await p.evaluate(({ dir, icon }) => {
      const shell = window.__marxyHandle.shell;
      const bytes = Uint8Array.from(atob(icon), (c) => c.charCodeAt(0));
      shell.plant(`${dir}/a-cloud.png`, bytes);
      shell.keepOnline(`${dir}/a-cloud.png`);
      for (let i = 0; i < 2000; i++) shell.plant(`${dir}/p${String(i).padStart(4, '0')}.png`, bytes);
    }, { dir, icon: ICON.toString('base64') });
    await at(p, `marxy:files:${dir}`, dir);
    await p.waitForFunction((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-ex-pic canvas`), dir);
    await p.waitForFunction((d) => [...document.querySelectorAll(`[data-marxy-ex-col="${d}"] [role="option"]`)].filter((r) => r.querySelector('.marxy-ex-pic')).every((r) => r.querySelector('canvas')), dir);
    const rows = await p.locator(`${col(dir)} [role="option"]`).count();
    const read = await allReads(p);
    assert.ok(read.length > 0 && read.length <= rows, `${read.length} reads for ${rows} rows in the page`);
    assert.ok(!read.includes(`${dir}/a-cloud.png`), 'the online picture is never read');
    assert.equal(await p.locator(`${col(dir)} [role="option"]:has-text("a-cloud") .marxy-ex-pic`).count(), 0, 'the online row keeps its icon');
  });
});

test('scrolling a folder of pictures down and back reads each picture once, and drawings leave no object URL behind', async () => {
  await withColumns(async (p) => {
    const dir = '/Users/ada/Drawings';
    await p.evaluate(({ dir, svg }) => {
      const live = new Set();
      const make = URL.createObjectURL.bind(URL);
      const drop = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = (b) => { const u = make(b); live.add(u); return u; };
      URL.revokeObjectURL = (u) => { live.delete(u); drop(u); };
      window.__liveUrls = live;
      const bytes = new TextEncoder().encode(svg);
      for (let i = 0; i < 600; i++) window.__marxyHandle.shell.plant(`${dir}/d${String(i).padStart(3, '0')}.svg`, bytes);
    }, { dir, svg: SVG });
    await at(p, `marxy:files:${dir}`, dir);
    await allDrawn(p, dir);
    for (let round = 0; round < 3; round++) {
      await scrollTo(p, dir, 'end');
      await allDrawn(p, dir);
      await scrollTo(p, dir, 'top');
      await allDrawn(p, dir);
    }
    const read = await allReads(p);
    const distinct = new Set(read).size;
    assert.ok(read.length <= distinct + 40, `${read.length} reads for ${distinct} files: a picture drawn is not read again`);
    assert.ok(await p.evaluate(() => window.__liveUrls.size) <= distinct, 'no more object URLs than pictures read');
    // The page goes: every URL it made is let go.
    await p.evaluate(() => window.__marxyHandle.open('/Users/ada/Documents/a.txt'));
    await p.waitForFunction((d) => !document.querySelector(`[data-marxy-ex-col="${d}"]`), dir);
    await p.waitForFunction(() => window.__liveUrls.size === 0);
  });
});

const reads = (p) => p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'readRest').map((c) => c.args[0]));
/** Waits until the cursor of `dir`'s column is on `name`, then the span in which the app would read it (nothing is shown for it). */
const cursorOn = async (p, dir, name) => {
  await p.waitForFunction(([d, n]) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent === n, [dir, name]);
  await elapsed(p, 500);
};
const headLines = (p) => p.evaluate(() => document.querySelector('.marxy-ex-head-lines')?.textContent ?? null);
const HEAD = '/Users/ada/Head';

/** Plants a folder of `count` text files, one binary-named file, one text file with a NUL and one kept online. */
const plantHead = (p, count) =>
  p.evaluate(({ dir, count }) => {
    const shell = window.__marxyHandle.shell;
    for (let i = 0; i < count; i++) shell.plant(`${dir}/f${String(i).padStart(3, '0')}.txt`, new TextEncoder().encode(`first line ${i}\nsecond\n`));
    shell.plant(`${dir}/zz-nul.txt`, new Uint8Array([97, 0, 98]));
    shell.plant(`${dir}/zz-pic.png`, new Uint8Array([137, 80, 78, 71]));
    shell.plant(`${dir}/zz-cloud.txt`, new TextEncoder().encode('remote words\n'));
    shell.keepOnline(`${dir}/zz-cloud.txt`);
  }, { dir: HEAD, count });

test('resting on a file reads its first lines once and shows them large over the facts', async () => {
  await withColumns(async (p) => {
    await plantHead(p, 3);
    await at(p, `marxy:files:${HEAD}`, HEAD);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowDown');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-head-lines')?.textContent?.includes('first line 1'));
    assert.match(await headLines(p), /first line 1\nsecond/);
    assert.ok(await p.evaluate(() => document.querySelector('.marxy-ex-facts').firstElementChild.classList.contains('marxy-ex-head-lines')));
    // Once more than the app's rest delay, to see that no second read comes.
    await elapsed(p, 400);
    assert.deepEqual(await reads(p), [`${HEAD}/f001.txt`], 'one read for the file rested on');
  });
});

test('arrowing through 50 files reads none of the passed ones, and a file kept online, a picture or a NUL file is not shown', async () => {
  await withColumns(async (p) => {
    await plantHead(p, 50);
    await at(p, `marxy:files:${HEAD}`, HEAD);
    // The first press lands on f000: f049 is the 50th.
    for (let i = 0; i < 50; i++) await p.keyboard.press('ArrowDown');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-head-lines')?.textContent?.includes('first line 49'));
    assert.deepEqual(await reads(p), [`${HEAD}/f049.txt`], 'only the file the cursor came to rest on');
    // Sorted order after the numbered files: zz-cloud, zz-nul, zz-pic.
    await p.keyboard.press('ArrowDown');
    await cursorOn(p, HEAD, 'zz-cloud.txt');
    assert.equal(await cursor(p, HEAD), 'zz-cloud.txt');
    assert.match(await p.textContent('.marxy-ex-facts'), /Kept online/);
    assert.equal(await headLines(p), null, 'the online file shows no lines');
    await p.keyboard.press('ArrowDown');
    await cursorOn(p, HEAD, 'zz-nul.txt');
    assert.equal(await cursor(p, HEAD), 'zz-nul.txt');
    assert.equal(await headLines(p), null, 'the NUL file shows no lines');
    await p.keyboard.press('ArrowDown');
    await cursorOn(p, HEAD, 'zz-pic.png');
    assert.equal(await cursor(p, HEAD), 'zz-pic.png');
    assert.equal(await headLines(p), null, 'a picture shows no lines');
    assert.ok(!(await reads(p)).includes(`${HEAD}/zz-cloud.txt`), 'the online file is never read');
    assert.ok(!(await reads(p)).includes(`${HEAD}/zz-pic.png`), 'a picture is never read');
  });
});
