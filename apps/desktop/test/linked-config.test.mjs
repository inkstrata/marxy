// Marxy's folder reached through a link (`~/.config/marxy` into a folder of dotfiles): the watch there names a file where it
// really is, and what the reader keeps by hand in it is taken all the same. Over the memory shell, whose watch names files as
// the system's does.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { harnessBase, shippedSkeleton } from './support/two-pane.mjs';
import { openBrowser, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip }, fn);

const ASKED = '/home/ada/.config/marxy';
const REAL = '/home/ada/dotfiles/marxy';

test('config.toml, collection.toml and an open document in a linked folder: an edit made where they really are shows at once', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const base = await harnessBase();
    const { style, body } = shippedSkeleton();
    await page.route(`${base}app.html`, async (route) => {
      const response = await route.fetch();
      const html = (await response.text())
        .replace('</head>', `<style>${style}</style></head>`)
        .replace(/<body[^>]*>/, '<body data-marxy-mode="rendered" data-marxy-variant="dark">')
        .replace('<article id="doc" class="marxy-article"></article>', body);
      await route.fulfill({ response, body: html });
    });
    await page.goto(`${base}app.html`);
    await page.waitForFunction(() => typeof window.marxyApp?.start === 'function');
    await page.evaluate(async ({ asked, real }) => {
      const enc = (text) => new TextEncoder().encode(text);
      const { createMemoryShell } = await import('/src/shell/memory.ts');
      const { bootApplication } = await import('/src/main.ts');
      // The memory shell follows a link to a folder in `realPath` and in its watch, not in a read: each file is there by both ways.
      const shell = createMemoryShell(Object.fromEntries([
        ['/n/plan.md', enc('# Plan\n')],
        ...[asked, real].flatMap((dir) => [[`${dir}/config.toml`, enc('size = 22\n')], [`${dir}/notes.md`, enc('# Notes\n\nAs it was.\n')]]),
      ]));
      shell.link(asked, real);
      shell.configPaths = async () => ({ config: `${asked}/config.toml`, data: '/data' });
      const handle = await bootApplication(shell, { argv: [`${asked}/notes.md`] });
      await handle.ready;
      await handle.collection.loaded;
      window.__marxyHandle = handle;
      // Another program's save: a file written beside it, then renamed over it.
      window.__elsewhere = (name, text) => {
        for (const dir of [asked, real]) shell.plant(`${dir}/${name}`, enc(text));
        shell.emit([{ kind: 'renamed', path: `${real}/${name}.tmp`, to: `${real}/${name}` }]);
      };
    }, { asked: ASKED, real: REAL });

    assert.equal(await page.evaluate(() => window.__marxyHandle.currentPath()), `${ASKED}/notes.md`, 'the document keeps the way the reader took');
    await page.evaluate(() => window.__elsewhere('notes.md', '# Notes\n\nEdited elsewhere.\n'));
    await page.waitForFunction(() => document.getElementById('doc')?.textContent?.includes('Edited elsewhere.'));

    await page.evaluate(() => window.__elsewhere('collection.toml', '[[root]]\npath = "/n"\n'));
    await page.waitForFunction(() => window.__marxyHandle.index.entries().some((e) => e.path === '/n/plan.md'));

    await page.keyboard.press('ControlOrMeta+Comma');
    await page.waitForSelector('[data-marxy-setting="show_whitespace"] input[role="switch"]', { state: 'attached' });
    await page.evaluate(() => window.__elsewhere('config.toml', 'size = 22\nshow_whitespace = true\n'));
    await page.waitForFunction(() => document.querySelector('[data-marxy-setting="show_whitespace"] input[role="switch"]')?.checked === true);
  } finally {
    await browser.close();
  }
});
