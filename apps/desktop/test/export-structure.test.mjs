// Export as a web page keeps the page's structure: heading ids so its `#anchor` links land, the footnote rule and numbered
// list whole with back links that resolve, and a single item or row set in its own list or table.
// Playwright WebKit.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { fileText, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const DOC = '# Café notes\n\nSee [the notes](#café-notes) and a claim[^a] and another[^b].\n\n1. One\n2. Two\n3. Three\n\n| a | b |\n| - | - |\n| 1 | 2 |\n| 3 | 4 |\n\n[^a]: First note.\n[^b]: Second note.\n';
const PATH = '/r/notes.md';

const openExport = async (page) => {
  await page.evaluate(async () => {
    await window.__marxyHandle.commands().find((c) => c.id === 'document.export').run({});
  });
  await page.waitForSelector('.marxy-drawer .marxy-l-body[data-marxy-left="export"] [data-marxy-left-row="a:html"]');
};

test('an exported page keeps heading ids and the list of notes', async () => {
  await withFrame({ files: { [PATH]: DOC }, open: [PATH] }, async (page) => {
    await openExport(page);
    await page.evaluate(() => window.__marxyHandle.shell.queueSaveDialog('/out/notes.html'));
    await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'writeFileAtomic' && c.args[0] === '/out/notes.html'));
    const html = await fileText(page, '/out/notes.html');
    assert.match(html, /<h1 id="café-notes">/);
    assert.match(html, /href="#café-notes"/);
    assert.match(html, /<hr\s*\/?>\s*<ol>\s*<li id="marxy-fn-1">[\s\S]*<li id="marxy-fn-2">[\s\S]*<\/ol>/);
    for (const n of [1, 2]) {
      assert.match(html, new RegExp(`href="#marxy-fnref-${n}"`));
      assert.match(html, new RegExp(`id="marxy-fnref-${n}"`));
    }
  });
});

test('a part of a list or a table is exported with its list or table', async () => {
  await withFrame({ files: { [PATH]: DOC }, open: [PATH] }, async (page) => {
    await page.waitForSelector('.marxy-pane article [data-marxy-s]');
    const parts = await page.evaluate(async (text) => {
      const { partHtml } = await import('/src/export/page.ts');
      const article = document.querySelector('.marxy-pane article');
      const at = (needle) => new TextEncoder().encode(text.slice(0, text.indexOf(needle))).length;
      const part = (start, end) => partHtml(article, { range: { start, end }, folds: 'shown', notes: null, lineOf: () => 0 });
      const item = part(at('2. Two'), at('3. Three'));
      const row = part(at('| 3 | 4 |'), at('| 3 | 4 |') + '| 3 | 4 |'.length);
      return { item, row };
    }, DOC);
    assert.match(parts.item, /<ol start="2">[\s\S]*Two[\s\S]*<\/ol>/);
    assert.match(parts.row, /<table>[\s\S]*<tbody>[\s\S]*<td>3<\/td>[\s\S]*<\/table>/);
  });
});

test('one web page of two files with footnotes and the same heading keeps each file\'s links in its own file', async () => {
  const A = '/r/a.md';
  const B = '/r/b.md';
  const text = (who) => `# Notes\n\nSee [up](#notes) and a claim[^1] from ${who}.\n\n[^1]: Note of ${who}.\n`;
  await withFrame({ files: { [A]: text('a'), [B]: text('b') }, open: [A] }, async (page) => {
    await page.evaluate(() => {
      window.__marxyHandle.frame().left.show('places', undefined, false);
    });
    await page.waitForSelector('.marxy-drawer .marxy-l-body[data-marxy-left="places"]');
    await page.evaluate((ps) => {
      const st = window.__marxyHandle.frame().left.stateOf('places');
      for (const p of ps) st.sel.add(p);
    }, [A, B]);
    await page.evaluate(() => window.__marxyHandle.frame().left.show('export', undefined, false));
    await page.waitForSelector('.marxy-drawer .marxy-l-body[data-marxy-left="export"] [data-marxy-left-row="a:html1"]');
    await page.click('.marxy-drawer [data-marxy-left-row="a:html1"] .marxy-l-nm');
    await page.evaluate(() => window.__marxyHandle.shell.queueSaveDialog('/out/both.html'));
    await page.evaluate(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-body .marxy-l-btns button')].find((b) => b.textContent.trim().startsWith('Save the page'))?.click());
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'writeFileAtomic' && c.args[0] === '/out/both.html'), undefined, { timeout: 8000 });
    const html = await fileText(page, '/out/both.html');
    const ids = [...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `no id twice: ${ids.join(' ')}`);
    const [first, second] = html.split('<section>').slice(1);
    for (const [part, n] of [[first, 1], [second, 2]]) {
      assert.match(part, new RegExp(`<h1 id="f${n}-notes">`));
      assert.match(part, new RegExp(`href="#f${n}-notes"`));
      assert.match(part, new RegExp(`<li id="f${n}-marxy-fn-1">`));
      assert.match(part, new RegExp(`href="#f${n}-marxy-fnref-1"`));
      assert.match(part, new RegExp(`id="f${n}-marxy-fnref-1"`));
    }
  });
});
