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
  // Links with nothing beside them: a list's, and paragraphs of their own.
  '/r/docs/index.md': '# Index\n\n- [notes](notes.md)\n- [data](data.json)\n\n[plan](plan.md)\n\n[tools](tools/run.mjs)\n\nThe end.\n',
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

const INDEX = ['/r/docs/index.md'];
const headOf = (page) => page.textContent(`${MENU} .marxy-verb-menu-head`);
const selected = (page) =>
  page.evaluate(() => {
    const sel = window.__marxyHandle.selection.state().selection;
    const bytes = window.__marxyHandle.document().snapshot().buffer.bytes;
    const src = sel.kind === 'node' ? sel.node.src : sel.range;
    return { type: sel.kind === 'node' ? sel.node.type : sel.kind, text: src && 'end' in src ? new TextDecoder().decode(bytes.subarray(src.start, src.end)) : null, on: sel.el?.localName ?? null };
  });
/** Sets the page again under the selection: from an edit below it, then from one above, which moves its bytes; then as it was. */
async function pageSetAgain(page, edits = ['end', 'start']) {
  for (const [i, at] of edits.entries()) {
    await page.evaluate((where) => {
      const h = window.__marxyHandle;
      const snap = h.document().snapshot();
      const byte = where === 'end' ? snap.buffer.bytes.length : 0;
      return h.dispatch({ type: 'apply', range: { file: snap.path, start: byte, end: byte }, replacement: 'More.\n\n', label: 'edit', baseVersion: snap.version });
    }, at);
    await page.waitForFunction((n) => (document.querySelector('article#doc').textContent.match(/More\./g) ?? []).length === n, i + 1);
  }
  for (const _ of edits) await page.evaluate(() => window.__marxyHandle.dispatch({ type: 'undo' }));
  await page.waitForFunction(() => !document.querySelector('article#doc').textContent.includes('More.'));
}

/** Right-clicks the empty stretch at the end of the line `href`'s link stands on: its list item's, or its paragraph's. */
async function menuBeside(page, href) {
  const at = await page.evaluate((h) => {
    const link = document.querySelector(`article#doc a[href="${h}"]`);
    const around = link.closest('li, p').getBoundingClientRect();
    const own = link.getBoundingClientRect();
    return { x: around.right - 8, y: own.top + own.height / 2 };
  }, href);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.waitForSelector(MENU);
  return page.evaluate((m) => [...document.querySelectorAll(`${m} .marxy-verb-menu-title`)].map((t) => t.textContent), MENU);
}

test('a link that is a whole list item or paragraph has the link\'s menu; the line beside it keeps its own', async () => {
  await withPlan(async (page) => {
    await page.waitForFunction(() => window.__marxyHandle.index.entries().some((e) => e.path === '/r/docs/tools/run.mjs'));
    for (const [href, head, whole] of [['notes.md', 'notes.md', '- [notes](notes.md)'], ['plan.md', 'plan.md', '[plan](plan.md)']]) {
      const rows = await menuOn(page, href);
      assert.equal(rows[0], 'Go', String(rows));
      assert.ok(rows.includes('Copy address') && rows.includes('Open beside'), String(rows));
      assert.equal(await headOf(page), head);
      const link = await selected(page);
      assert.deepEqual([link.type, link.on], ['link', 'a']);
      await closeMenu(page);
      // The page set again finds the link, not the paragraph of the same bytes.
      await pageSetAgain(page);
      assert.deepEqual(await selected(page), link, 'the link is still what is selected');
      const beside = await menuBeside(page, href);
      assert.ok(!beside.includes('Go') && !beside.includes('Copy address') && beside.includes('Edit'), String(beside));
      assert.equal((await selected(page)).text, whole);
      await closeMenu(page);
      assert.equal(await path(page), INDEX[0], 'a right-click follows nothing');
    }
    await menuOn(page, 'notes.md');
    await row(page, 'Go').click();
    await opened(page, '/r/docs/notes.md');
  }, INDEX);
});

test('a line that is one link is still a paragraph to the cursor, a run, a copy and a drag', async () => {
  await withPlan(async (page) => {
    const pasted = () => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => /^clipboardWrite/.test(c.method)).length);
    // A tight list's paragraph has the link's element alone: put on it (a search hit, an edit left), the cursor names the
    // paragraph, also once the page is set again.
    await page.evaluate(() => window.__marxyHandle.selection.selectBlockAtByte(12));
    assert.deepEqual(await selected(page), { type: 'paragraph', text: '[notes](notes.md)', on: 'a' });
    await pageSetAgain(page);
    assert.deepEqual(await selected(page), { type: 'paragraph', text: '[notes](notes.md)', on: 'a' });
    await page.keyboard.press('ContextMenu');
    await page.waitForSelector(MENU);
    assert.equal(await headOf(page), 'Paragraph');
    await closeMenu(page);
    // A shift+click from a lone link's line to the next makes a run of the two paragraphs, which a new page keeps.
    await menuBeside(page, 'plan.md');
    await closeMenu(page);
    await pageSetAgain(page);
    assert.deepEqual(await selected(page), { type: 'paragraph', text: '[plan](plan.md)', on: 'p' });
    const before = await pasted();
    await page.keyboard.press('ControlOrMeta+c');
    await page.waitForFunction((n) => window.__marxyHandle.shell.calls.filter((c) => /^clipboardWrite/.test(c.method)).length > n, before);
    await click(page, 'tools/run.mjs', { modifiers: ['Shift'] });
    const run = { type: 'blocks', text: '[plan](plan.md)\n\n[tools](tools/run.mjs)', on: null };
    assert.deepEqual(await selected(page), run);
    await pageSetAgain(page, ['end']);
    assert.deepEqual(await selected(page), run);
    assert.equal(await path(page), INDEX[0], 'and follows nothing');
    // Letters dragged over inside the link are the reader's selection.
    const box = await page.locator('article#doc a[href="plan.md"]').boundingBox();
    await page.evaluate(() => {
      const text = document.querySelector('article#doc a[href="plan.md"]').firstChild;
      getSelection().setBaseAndExtent(text, 0, text, 3);
    });
    await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.kind === 'text');
    await page.mouse.click(box.x + 4, box.y + box.height / 2, { button: 'right' });
    await page.waitForSelector(MENU);
    assert.equal(await headOf(page), 'Selected text');
    await closeMenu(page);
    // Pressed twice, it is followed as once.
    await page.evaluate(() => getSelection().removeAllRanges());
    await page.locator('article#doc a[href="plan.md"]').dblclick();
    await opened(page, '/r/docs/plan.md');
  }, INDEX);
});
