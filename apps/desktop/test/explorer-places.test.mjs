// Getting there in the column page: the head's path as a field (Go to folder, `/`, a click), a name or a path typed into it,
// Tab completing from one listing, hostile paths refused with a short notice, `+` adding a place and never a drive's root, and
// every jump a step of Back and Forward. Playwright WebKit over the memory shell and its made-up computers.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const files = {
  '/Users/ada/Documents/notes.md': '# Notes\n',
  '/Users/ada/Documents/alpha.txt': 'a\n',
  '/Users/ada/Documents/beta.txt': 'b\n',
  '/Users/ada/Downloads/z.txt': 'z\n',
  '/Users/ada/Desk/k.txt': 'k\n',
  '/Users/ada/Desk/inner/deep.txt': 'd\n',
  '/Users/ada/Wide/a.md': '# A\n',
};
const DOCS = '/Users/ada/Documents';
const withPlaces = (fn) => withFrame({ files, open: [`${DOCS}/alpha.txt`] }, fn);

const col = (dir) => `[data-marxy-ex-col="${dir}"]`;
const ready = (p, dir) => p.waitForSelector(`${col(dir)}[data-marxy-ex-state="ready"] [role="option"]`);
const colsDrawn = (p) => p.evaluate(() => [...document.querySelectorAll('[data-marxy-ex-col]')].map((e) => e.getAttribute('data-marxy-ex-col')));
const cursor = (p, dir) => p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent ?? null, dir);
const address = (p) => p.evaluate(() => window.__marxyHandle.panes().focused.path());
const atAddress = (p, a) =>
  p.waitForFunction((x) => window.__marxyHandle.panes().focused.path() === x, a, { timeout: 10_000 }).catch(async (e) => {
    const now = await p.evaluate(() => `${window.__marxyHandle.panes().focused.path()} focus=${document.activeElement?.className} notices=${[...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join('|')}`);
    throw new Error(`${e.message}\nwanted ${a}, at ${now}`);
  });
const field = (p) => p.$('.marxy-ex-path');
const crumbs = (p) => p.evaluate(() => [...document.querySelectorAll('.marxy-ex-crumb')].map((e) => e.textContent));
const notices = (p) => p.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((e) => e.textContent));
const calls = (p, method) => p.evaluate((m) => window.__marxyHandle.shell.calls.filter((c) => c.method === m).length, method);

async function at(p, folder) {
  await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
  await p.evaluate((a) => window.__marxyHandle.open(a), folder === null ? 'marxy:files' : `marxy:files:${folder}`);
  await p.waitForSelector('[data-marxy-app-page="files"]');
  if (folder !== null) {
    await ready(p, folder);
    await p.focus(`${col(folder)} .marxy-ex-body`);
  }
}

/** Opens the field with `key`, types `text` over the path and presses Enter. */
async function typeIn(p, text) {
  await p.waitForSelector('.marxy-ex-path');
  await p.fill('.marxy-ex-path', text);
  await p.keyboard.press('Enter');
}

test('Go to folder (Mod+Shift+G) turns the path into a field holding it, and Esc gives the crumbs back with the focus in the columns', async () => {
  await withPlaces(async (p, { mod }) => {
    await at(p, DOCS);
    assert.deepEqual(await crumbs(p), ['This computer', '/', 'Users', 'ada', 'Documents']);
    await p.keyboard.press(`${mod}+Shift+G`);
    await p.waitForSelector('.marxy-ex-path');
    assert.equal(await p.inputValue('.marxy-ex-path'), DOCS);
    assert.equal(await p.evaluate(() => document.activeElement?.classList.contains('marxy-ex-path')), true);
    assert.equal(await p.evaluate(() => { const f = document.querySelector('.marxy-ex-path'); return f.selectionStart === 0 && f.selectionEnd === f.value.length; }), true, 'the path is selected, so typing replaces it');
    assert.equal(await p.evaluate(() => document.querySelectorAll('.marxy-ex-crumb').length), 0);
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('.marxy-ex-path'));
    assert.deepEqual(await crumbs(p), ['This computer', '/', 'Users', 'ada', 'Documents']);
    assert.equal(await p.evaluate(() => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col')), DOCS);
  });
});

test('/ in a column and a click on the path open the same field; a crumb still just goes there', async () => {
  await withPlaces(async (p) => {
    await at(p, DOCS);
    await p.keyboard.press('/');
    await p.waitForSelector('.marxy-ex-path');
    assert.equal(await p.inputValue('.marxy-ex-path'), DOCS);
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('.marxy-ex-path'));
    await p.click('.marxy-ex-here');
    await p.waitForSelector('.marxy-ex-path');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('.marxy-ex-path'));
    await p.click('.marxy-ex-crumb:text-is("Users")');
    await atAddress(p, 'marxy:files:/Users');
    assert.equal(await field(p), null);
  });
});

test('a path typed in the field goes there, and Back and Forward walk three jumps without a step of the cursor in them', async () => {
  await withPlaces(async (p, { mod }) => {
    await at(p, DOCS);
    await p.keyboard.press(`${mod}+Shift+G`);
    await typeIn(p, '/Users/ada/Desk');
    await atAddress(p, 'marxy:files:/Users/ada/Desk');
    await ready(p, '/Users/ada/Desk');
    assert.deepEqual(await colsDrawn(p), ['', '/', '/Users', '/Users/ada', '/Users/ada/Desk']);
    await p.keyboard.press('/');
    await typeIn(p, '/Users/ada/Downloads/');
    await atAddress(p, 'marxy:files:/Users/ada/Downloads');
    await ready(p, '/Users/ada/Downloads');
    await p.keyboard.press('/');
    await typeIn(p, '/Users/ada/Wide');
    await atAddress(p, 'marxy:files:/Users/ada/Wide');
    await ready(p, '/Users/ada/Wide');
    // Moving the cursor about in the folder is not a step.
    await p.focus(`${col('/Users/ada/Wide')} .marxy-ex-body`);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Alt+ArrowLeft');
    await atAddress(p, 'marxy:files:/Users/ada/Downloads');
    await ready(p, '/Users/ada/Downloads');
    await p.keyboard.press('Alt+ArrowLeft');
    await atAddress(p, 'marxy:files:/Users/ada/Desk');
    await ready(p, '/Users/ada/Desk');
    await p.keyboard.press('Alt+ArrowLeft');
    await atAddress(p, `marxy:files:${DOCS}`);
    await ready(p, DOCS);
    await p.keyboard.press('Alt+ArrowRight');
    await atAddress(p, 'marxy:files:/Users/ada/Desk');
  });
});

test('a name typed in the field jumps to that row of the column the cursor is in, ignoring case, and says so when there is none', async () => {
  await withPlaces(async (p) => {
    await at(p, DOCS);
    await p.keyboard.press('/');
    await typeIn(p, 'BET');
    await p.waitForFunction((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent === 'beta.txt', DOCS);
    assert.equal(await field(p), null, 'the field is gone once the jump is made');
    assert.equal(await address(p), `marxy:files:${DOCS}`, 'a jump inside the column is no step of Back');
    assert.equal(await p.evaluate(() => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col')), DOCS);
    await p.keyboard.press('/');
    await typeIn(p, 'zzz');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((e) => /No name in this column starts with zzz/.test(e.textContent)));
    assert.ok(await field(p), 'the field stays so the name can be mended');
  });
});

test('~ is the home folder at the start of a path only, and a file’s path lists its folder with the cursor on the file', async () => {
  await withPlaces(async (p) => {
    await at(p, DOCS);
    await p.keyboard.press('/');
    await typeIn(p, '~/Desk');
    await atAddress(p, 'marxy:files:/Users/ada/Desk');
    await ready(p, '/Users/ada/Desk');
    await p.keyboard.press('/');
    await typeIn(p, '~');
    await atAddress(p, 'marxy:files:/Users/ada');
    await ready(p, '/Users/ada');
    await p.keyboard.press('/');
    await typeIn(p, `${DOCS}/notes.md`);
    await atAddress(p, `marxy:files:${DOCS}#pick=notes.md`);
    await ready(p, DOCS);
    await p.waitForFunction((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent === 'notes.md', DOCS);
    assert.equal(await cursor(p, DOCS), 'notes.md');
    // A tilde elsewhere in the path is a name like any other.
    await p.waitForSelector(`${col(DOCS)}[data-marxy-ex-state="ready"]`);
    await p.keyboard.press('/');
    await typeIn(p, '/Users/ada/~/Desk');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((e) => /Nothing at \/Users\/ada\/~\/Desk/.test(e.textContent)));
  });
});

test('hostile paths are refused with a short notice: nothing is browsed, the page stays where it was and nothing throws', async () => {
  await withPlaces(async (p, { errors }) => {
    await at(p, DOCS);
    const here = await address(p);
    const before = await calls(p, 'browseDir');
    const bad = [
      ['/Users/ada/../../etc', /Type a full path/],
      ['..', /no \. or \.\./],
      ['\\\\server\\share', /network share/],
      ['\\\\?\\C:\\Windows', /network share/],
      ['C:foo', /with its separator/],
      ['sub/dir', /Type a full path/],
      ['/Users/ada/Desk/./inner', /Type a full path/],
      ['/Users/ada/Desk\u0007x', /control characters/],
    ];
    for (const [text, said] of bad) {
      await p.keyboard.press('/');
      await p.waitForSelector('.marxy-ex-path');
      await p.fill('.marxy-ex-path', text);
      await p.keyboard.press('Enter');
      await p.waitForFunction((re) => [...document.querySelectorAll('.marxy-notice-text')].some((e) => new RegExp(re).test(e.textContent)), said.source);
      assert.equal(await address(p), here, text);
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.querySelector('.marxy-ex-path'));
    }
    assert.equal(await calls(p, 'browseDir'), before, 'a refused spelling is never handed to the shell');
    assert.deepEqual(errors, []);
  });
});

test('a path that is not there, a trailing separator and a different case each end somewhere sensible', async () => {
  await withPlaces(async (p) => {
    await at(p, DOCS);
    const here = await address(p);
    await p.keyboard.press('/');
    await typeIn(p, '/Users/ada/Nope');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((e) => /Nothing at \/Users\/ada\/Nope/.test(e.textContent)));
    assert.equal(await address(p), here);
    await p.fill('.marxy-ex-path', '/Users/ada/Desk///');
    await p.keyboard.press('Enter');
    await atAddress(p, 'marxy:files:/Users/ada/Desk');
    await ready(p, '/Users/ada/Desk');
  });
});

test('Tab completes a folder from one listing of its parent per press, to the one folder or the start they share', async () => {
  await withPlaces(async (p) => {
    await at(p, DOCS);
    await p.keyboard.press('/');
    await p.waitForSelector('.marxy-ex-path');
    await p.fill('.marxy-ex-path', '/Users/ada/Des');
    const listed = await calls(p, 'browseDir');
    await p.keyboard.press('Tab');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-path')?.value === '/Users/ada/Desk/');
    assert.equal((await calls(p, 'browseDir')) - listed, 1, 'one listing for one press');
    assert.equal(await p.evaluate(() => document.activeElement?.classList.contains('marxy-ex-path')), true, 'Tab stays in the field');
    // Two folders start with Do: nothing more is shared, so nothing changes, and a letter more completes to one.
    await p.fill('.marxy-ex-path', '/Users/ada/Do');
    const again = await calls(p, 'browseDir');
    await p.keyboard.press('Tab');
    await p.waitForFunction((n) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'browseDir').length === n + 1, again);
    assert.equal(await p.inputValue('.marxy-ex-path'), '/Users/ada/Do');
    await p.fill('.marxy-ex-path', '/Users/ada/Docu');
    await p.keyboard.press('Tab');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-path')?.value === '/Users/ada/Documents/');
    // A folder that is not there completes to nothing, and the field is as it was.
    await p.fill('.marxy-ex-path', '/Users/ada/Nope/x');
    await p.keyboard.press('Tab');
    await p.waitForTimeout(100);
    assert.equal(await p.inputValue('.marxy-ex-path'), '/Users/ada/Nope/x');
    // A stem with no separator has no folder to list: no listing is read.
    await p.fill('.marxy-ex-path', 'bet');
    const none = await calls(p, 'browseDir');
    await p.keyboard.press('Tab');
    await p.waitForTimeout(100);
    assert.equal(await calls(p, 'browseDir'), none);
  });
});

test('opening and closing the field adds no listener to the document or the window', async () => {
  await withPlaces(async (p, { mod }) => {
    await at(p, DOCS);
    await p.evaluate(() => {
      window.__added = 0;
      for (const target of [document, window]) {
        const add = target.addEventListener.bind(target);
        target.addEventListener = (...args) => {
          window.__added++;
          return add(...args);
        };
      }
    });
    await p.keyboard.press(`${mod}+Shift+G`);
    await p.waitForSelector('.marxy-ex-path');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('.marxy-ex-path'));
    await p.keyboard.press('/');
    await p.waitForSelector('.marxy-ex-path');
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => window.__added), 0);
  });
});

test('+ adds the folder as a place, and never a drive’s root or This computer', async () => {
  await withPlaces(async (p) => {
    const toml = () => p.evaluate(() => window.__marxyHandle.shell.readFile('/collection.toml').then((b) => new TextDecoder().decode(b), () => ''));
    await at(p, '/Users/ada/Desk');
    await p.keyboard.press('+');
    await p.waitForFunction(() => window.__marxyHandle.shell.readFile('/collection.toml').then((b) => new TextDecoder().decode(b).includes('/Users/ada/Desk'), () => false));
    // The root of a volume is refused before anything is written.
    await at(p, '/');
    await p.keyboard.press('+');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((e) => /whole drive is never a place/.test(e.textContent)));
    assert.ok(!(await toml()).includes('path = "/"\n'), 'the root is not in collection.toml');
    await at(p, null);
    await p.focus(`${col('')} .marxy-ex-body`);
    await p.keyboard.press('+');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((e) => /Open a folder first/.test(e.textContent)));
    // The head's button does the same as the key.
    await at(p, '/Users/ada/Wide');
    await p.click('.marxy-ex-tools button:nth-child(3)');
    await p.waitForFunction(() => window.__marxyHandle.shell.readFile('/collection.toml').then((b) => new TextDecoder().decode(b).includes('/Users/ada/Wide'), () => false));
  });
});

test('c copies the path under the cursor, f finds in a folder that is a place, and ~ wants a file with another beside', async () => {
  await withPlaces(async (p) => {
    await at(p, '/Users/ada/Desk');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('c');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((e) => /Copied its path/.test(e.textContent)));
    const copied = await p.evaluate(async () => {
      const r = await window.__marxyHandle.shell.clipboardRead('public.utf8-plain-text');
      return r ? new TextDecoder().decode(r.bytes) : null;
    });
    assert.equal(copied, '/Users/ada/Desk/inner');
    // The Desk is not a place: Find says so and opens nothing.
    await p.keyboard.press('f');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((e) => /not in one/.test(e.textContent)));
    // ~ on a folder is not a compare.
    await p.keyboard.press('~');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((e) => /~ compares a file/.test(e.textContent)));
    // ~ on a file with no file beside says so.
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('~');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((e) => /Open a file beside/.test(e.textContent)));
  });
});

test('Places starts with This computer, and it opens the first column', async () => {
  await withPlaces(async (p) => {
    await showPanel(p, 'places');
    await p.waitForSelector('.marxy-drawer .marxy-l-prow[data-marxy-left-row="computer"]');
    assert.equal(await p.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-body .marxy-l-prow')?.getAttribute('data-marxy-left-row')), 'computer');
    await p.click('.marxy-drawer .marxy-l-prow[data-marxy-left-row="computer"]');
    await atAddress(p, 'marxy:files');
  });
});

test('a path typed in another case, with a trailing dot or space, or with doubled separators, is the one folder the shell names: one place, and the drive lists', async () => {
  await withFrame({ files: { 'C:/Users/ada/Notes/a.md': '# A\n', 'C:/Users/ada/Other/b.md': '# B\n' }, open: ['C:/Users/ada/Notes/a.md'] }, async (p) => {
    const toml = () => p.evaluate(() => window.__marxyHandle.shell.readFile('/collection.toml').then((b) => new TextDecoder().decode(b), () => ''));
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.windowsDesk);
    await p.evaluate(() => window.__marxyHandle.open('marxy:files:C:/Users/ada'));
    await p.waitForSelector('[data-marxy-app-page="files"]');
    await ready(p, 'C:/Users/ada');
    await p.focus(`${col('C:/Users/ada')} .marxy-ex-body`);
    for (const spelling of ['C:/Users/ada/Notes', 'c:/users/ada/notes', 'C:\\Users\\ada\\Notes.', 'C:\\Users\\ada\\Notes \\', 'c://Users//ada//NOTES']) {
      await p.keyboard.press('/');
      await typeIn(p, spelling);
      await atAddress(p, 'marxy:files:C:/Users/ada/Notes');
      await ready(p, 'C:/Users/ada/Notes');
      await p.focus(`${col('C:/Users/ada/Notes')} .marxy-ex-body`);
      await p.keyboard.press('+');
      await p.waitForFunction(() => window.__marxyHandle.shell.readFile('/collection.toml').then((b) => new TextDecoder().decode(b).includes('Notes'), () => false));
    }
    const text = await toml();
    assert.equal((text.match(/^\[\[root\]\]/gm) ?? []).length, 1, `one place, not ${text}`);
    assert.ok(text.includes('C:/Users/ada/Notes'), text);
    // The drive typed with doubled separators lists the drive.
    await p.keyboard.press('/');
    await typeIn(p, 'C://');
    await atAddress(p, 'marxy:files:C:/');
  });
});
