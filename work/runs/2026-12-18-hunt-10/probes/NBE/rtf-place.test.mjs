// A page that scrolls keeps the reader's place: a text file shown as written (one box, no byte ranges), an HTML file and a
// mail message (pages of the app's own that read and wrote no place). Each is scrolled, left for another file of its kind,
// then stepped Back (the first page at its place) and Forward (the second at its place). WebKit, over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { frames, skip, until } from './support/kit.mjs';
import { withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const rtf = (n, word) => `{\\rtf1\\ansi\\deff0 {\\fonttbl{\\f0 Arial;}}\n${Array.from({ length: n }, (_, i) => `\\pard ${word} paragraph ${i}, with some words in it.\\par`).join('\n')}\n}`;
const share = (page, s) => page.evaluate((s) => { const el = document.querySelector(s); const r = el ? el.scrollHeight - el.clientHeight : 0; return r > 100 ? el.scrollTop / r : null; }, s);
const SEL = '.marxy-office';
test('rtf comes back to its place after leaving and returning', async () => {
  const files = { '/r/README.md': '# Here\n', '/r/a.rtf': rtf(600, 'first') };
  await withFrame({ files, open: ['/r/a.rtf'] }, async (page) => {
    await until(page, (s) => { const el = document.querySelector(s); return el && el.scrollHeight - el.clientHeight > 1000; }, SEL);
    await page.evaluate((s) => { const el = document.querySelector(s); el.scrollTop = 0.5 * (el.scrollHeight - el.clientHeight); }, SEL);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    console.log('scrolled to', await share(page, SEL));
    await page.evaluate(() => window.__marxyHandle.open('/r/README.md'));
    await until(page, () => window.__marxyHandle.panes().focused.path() === '/r/README.md');
    await page.evaluate(() => window.__marxyHandle.open('/r/a.rtf'));
    await until(page, () => window.__marxyHandle.panes().focused.path() === '/r/a.rtf');
    await until(page, (s) => { const el = document.querySelector(s); return el && el.scrollHeight - el.clientHeight > 1000; }, SEL);
    await frames(page, 30);
    console.log('after return', await share(page, SEL));
    assert.ok(Math.abs((await share(page, SEL)) - 0.5) < 0.03);
  });
});
