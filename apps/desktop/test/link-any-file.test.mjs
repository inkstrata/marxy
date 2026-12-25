// A link in a page opens whatever it names: a data file, a script, a picture, a program's card, a folder as its column
// page, each as a list in the drawer would open it, with Back to the page. A program is never started, and a link that a
// symlink takes out of the repository opens nothing. The refusals by spelling (another machine, a drive, a scheme, outside
// the repository) are names/link-target.test.ts's. Booted on the shipped skeleton over the memory shell.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test as nodeTest } from 'node:test';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
import { openBrowser, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const fixture = (...p) => readFileSync(join(fileURLToPath(new URL('../../../fixtures/', import.meta.url)), ...p));
const HREFS = ['data.json', 'tools/run.mjs', 'pictures/logo.png', 'tools/setup.exe', 'tools', 'tools/', '../dist', 'run.mjs#L250', 'gone.csv', 'away', 'away/key.json', '../../etc/x.json', 'notes.md'];
const files = {
  '/r/README.md': '# Root\n',
  '/r/docs/plan.md': `# Plan\n\n${HREFS.map((h) => `- See [${h}](${h}) for it.`).join('\n')}\n`,
  '/r/docs/notes.md': '# Notes\n',
  '/r/docs/data.json': '{ "name": "tide", "metres": 4 }\n',
  '/r/docs/run.mjs': Array.from({ length: 400 }, (_, i) => `const n${i + 1} = ${i + 1};`).join('\n'),
  '/r/docs/tools/run.mjs': 'export const run = () => 42;\n',
  '/r/docs/tools/setup.exe': fixture('programs', 'tidemark-setup.exe'),
  '/r/docs/pictures/logo.png': fixture('corpus', 'image.png'),
  '/r/dist/app.js': 'void 0;\n',
  '/elsewhere/key.json': '{ "secret": true }\n',
};

async function withPlan(fn, open = ['/r/docs/plan.md'], full = false) {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    await bootTwoPanes(page, { files, open, full });
    await page.evaluate(async () => {
      const { rememberImageRoot } = await import('/src/render/images.ts');
      rememberImageRoot('/r/docs/plan.md', '/r');
      window.__marxyHandle.shell.link('/r/docs/away', '/elsewhere');
    });
    await fn(page);
  } finally {
    await browser.close();
  }
}

const path = (page, slot = 0) => page.evaluate((s) => window.__marxyHandle.panes().panes[s]?.path() ?? null, slot);
const click = (page, href, o) => page.locator(`article#doc a[href="${href}"]`).click(o);
const opened = (page, want, slot = 0) => page.waitForFunction(({ s, p }) => window.__marxyHandle.panes().panes[s]?.path() === p, { s: slot, p: want });
const texts = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-notice .marxy-notice-text')].map((el) => el.textContent));
async function back(page) {
  await page.evaluate(() => window.__marxyHandle.selection.back());
  await opened(page, '/r/docs/plan.md');
  await page.waitForSelector('article#doc a[href="data.json"]');
}

test('a plain click opens a data file, a script, a picture and a folder, and Back comes home from each', async () => {
  await withPlan(async (page) => {
    for (const [href, to, shows] of [
      ['data.json', '/r/docs/data.json', '4'],
      ['tools/run.mjs', '/r/docs/tools/run.mjs', 'export const run'],
      ['pictures/logo.png', '/r/docs/pictures/logo.png', null],
      ['tools', 'marxy:files:/r/docs/tools', 'setup.exe'],
      ['tools/', 'marxy:files:/r/docs/tools', 'run.mjs'],
      ['../dist', 'marxy:files:/r/dist', 'app.js'],
      ['notes.md', '/r/docs/notes.md', 'Notes'],
    ]) {
      await click(page, href);
      await opened(page, to);
      if (shows) await page.waitForFunction((t) => document.querySelector('.marxy-pane').textContent.includes(t), shows);
      else await page.waitForSelector('[data-marxy-viewer="image"] img');
      assert.deepEqual(await texts(page), [], href);
      await back(page);
    }
  });
});

test('a link with a line lands on it in a file of code', async () => {
  await withPlan(async (page) => {
    await click(page, 'run.mjs#L250');
    await opened(page, '/r/docs/run.mjs');
    await page.waitForFunction(() => {
      const pane = document.querySelector('.marxy-pane');
      const box = pane.getBoundingClientRect();
      const walk = document.createTreeWalker(pane, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (!n.data.includes('n250')) continue;
        const r = document.createRange();
        r.selectNodeContents(n.parentElement);
        const at = r.getBoundingClientRect();
        if (at.top >= box.top && at.top < window.innerHeight) return true;
      }
      return false;
    });
  });
});

test('a program shows its card, and nothing starts, loads or reveals it', async () => {
  await withPlan(async (page) => {
    await page.evaluate(() => window.__marxyHandle.shell.allow({ openFiles: true, reveal: true }));
    await click(page, 'tools/setup.exe');
    await opened(page, '/r/docs/tools/setup.exe');
    await page.waitForFunction(() => document.querySelector('.marxy-fcard-name')?.textContent === 'setup.exe');
    assert.equal(await page.isDisabled('.marxy-fcard-acts button:text-is("Open")'), true);
    const calls = await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.args[0] === '/r/docs/tools/setup.exe').map((c) => c.method));
    assert.ok(!calls.includes('readFile') && !calls.includes('peekFile'), 'never read whole');
    assert.ok(!calls.some((m) => /open|reveal|exec|spawn|run/i.test(m)), calls.join());
  });
});

test('a folder or a file that a symlink takes out of the repository opens nothing', async () => {
  await withPlan(async (page) => {
    for (const href of ['away', 'away/key.json']) {
      await click(page, href);
      await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent.startsWith('That link leads out of this folder or repository')));
      assert.equal(await path(page), '/r/docs/plan.md', href);
      const asked = await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method !== 'realPath' && /^\/(elsewhere|r\/docs\/away)/.test(String(c.args[0]))).map((c) => c.method));
      assert.deepEqual(asked, [], 'nothing there is looked at or read');
      await page.evaluate(() => document.querySelectorAll('.marxy-notice').forEach((n) => n.remove()));
    }
  });
});

test('a link to nothing, and one that climbs out by its spelling, say so and leave the page', async () => {
  await withPlan(async (page) => {
    await click(page, 'gone.csv');
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent === 'Nothing could be found where that link leads · nothing was opened.'));
    await click(page, '../../etc/x.json');
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((n) => /^That link points outside this repository/.test(n.textContent)));
    assert.equal(await path(page), '/r/docs/plan.md');
    assert.equal(await page.evaluate(() => window.__marxyHandle.shell.calls.some((c) => String(c.args[0]).startsWith('/etc'))), false);
  });
});

test('a pin on a link whose file has since gone can still be taken off there', async () => {
  await withPlan(async (page) => {
    const env = (act) => page.evaluate(async (a) => (await import('/src/files/env-of.ts')).fileEnvOf(window.__marxyHandle)[a]('/r/docs/gone.csv'), act);
    await env('togglePin');
    assert.equal(await env('isPinned'), true);
    await page.evaluate(() => document.querySelectorAll('.marxy-notice').forEach((n) => n.remove()));
    await click(page, 'gone.csv', { button: 'right' });
    await page.locator('[role="menu"] [role="menuitem"]', { hasText: 'Unpin' }).click();
    assert.equal(await env('isPinned'), false);
    assert.deepEqual(await texts(page), ['Unpinned gone.csv']);
    // Booted whole: pins are kept by the Line.
  }, ['/r/docs/plan.md'], true);
});

test('Mod+click opens a picture and a folder in the other pane, and this one stays', async () => {
  await withPlan(async (page) => {
    for (const [href, to] of [['pictures/logo.png', '/r/docs/pictures/logo.png'], ['tools', 'marxy:files:/r/docs/tools']]) {
      await click(page, href, { modifiers: ['ControlOrMeta'] });
      await opened(page, to, 1);
      assert.equal(await path(page), '/r/docs/plan.md');
      assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.slot), 0);
    }
  });
});

const MENU = '.marxy-verb-menu';
const row = (page, title) => page.locator(`${MENU} [role="menuitem"]`, { has: page.locator('.marxy-verb-menu-title', { hasText: new RegExp(`^${title}`) }) });
async function menuOn(page, href) {
  await click(page, href, { button: 'right' });
  await page.waitForSelector(MENU);
  return page.evaluate((m) => [...document.querySelectorAll(`${m} .marxy-verb-menu-title`)].map((t) => t.textContent), MENU);
}
async function closeMenu(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction((m) => !document.querySelector(m), MENU);
}

test('the menu on a link has a file\'s rows for a file, a folder\'s for a folder, and none for a name that says neither', async () => {
  await withPlan(async (page) => {
    await page.waitForFunction(() => window.__marxyHandle.index.entries().some((e) => e.path === '/r/docs/tools/run.mjs'));
    assert.ok((await menuOn(page, 'data.json')).includes('Open beside'));
    await closeMenu(page);
    for (const href of ['tools', 'tools/']) {
      const rows = await menuOn(page, href);
      assert.ok(rows.includes('Search here') || rows.some((r) => /^Reveal|^Copy path/.test(r)), `${href}: ${rows}`);
      assert.ok(!rows.includes('Open beside'), `${href}: ${rows}`);
      await closeMenu(page);
    }
    const dist = await menuOn(page, '../dist');
    assert.ok(dist.includes('Go') && dist.includes('Copy address'), String(dist));
    assert.ok(!dist.some((r) => /^Open beside|^Open with|^Pin|^Show in/.test(r)), String(dist));
  });
});

test('no row of the menu takes a link out of the repository through a symlink', async () => {
  await withPlan(async (page) => {
    await page.evaluate(() => {
      window.__handed = [];
      window.__marxyHandle.shell.allow({ openFiles: true, reveal: true });
      window.__marxyHandle.shell.openInSystem = async (path, how) => void window.__handed.push([path, how]);
    });
    const rows = await menuOn(page, 'away/key.json');
    await closeMenu(page);
    const acts = rows.filter((r) => /^Open |^Reveal|^Show in|^Pin/.test(r));
    assert.ok(acts.includes('Open beside') && acts.includes('Open with the system') && acts.some((r) => /^Reveal/.test(r)), String(rows));
    for (const title of acts) {
      await menuOn(page, 'away/key.json');
      await row(page, title).click();
      await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent.startsWith('That link leads out of this folder or repository')));
      await page.evaluate(() => document.querySelectorAll('.marxy-notice').forEach((n) => n.remove()));
    }
    assert.equal(await path(page, 1), null, 'nothing opened beside');
    const asked = await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method !== 'realPath' && /^\/(elsewhere|r\/docs\/away)/.test(String(c.args[0]))).map((c) => c.method));
    assert.deepEqual(asked, [], 'nothing there was read');
    assert.deepEqual(await page.evaluate(() => window.__handed), [], 'and nothing was handed over');
    // The same row on a file inside does hand it over.
    await menuOn(page, 'data.json');
    await row(page, 'Open with the system').click();
    await page.waitForFunction(() => window.__handed.length === 1);
    assert.deepEqual(await page.evaluate(() => window.__handed), [['/r/docs/data.json', 'open']]);
  });
});
