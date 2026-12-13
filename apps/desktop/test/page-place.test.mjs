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

const lines = (n, word) => `${Array.from({ length: n }, (_, i) => `${word} line ${i} here`).join('\n')}\n`;
const html = (n, word) => `<!doctype html><title>${word}</title>${Array.from({ length: n }, (_, i) => `<p>${word} paragraph ${i}, with some words in it.</p>`).join('')}\n`;
const mail = (n, word) =>
  [
    'From: Ann <ann@example.org>',
    'To: Ben <ben@example.org>',
    `Subject: ${word}`,
    'Date: Mon, 2 Nov 2026 08:14:00 +0000',
    'Message-ID: <' + word + '@example.org>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    Array.from({ length: n }, (_, i) => `${word} paragraph ${i}, with some words in it.`).join('\n\n'),
    '',
  ].join('\r\n');

const KINDS = [
  { name: 'a plain text file of one block', a: '/r/a.txt', b: '/r/b.txt', make: (w) => lines(400, w), scroller: null },
  { name: 'an HTML page', a: '/r/a.html', b: '/r/b.html', make: (w) => html(500, w), scroller: '.marxy-htmlpage' },
  { name: 'a mail message', a: '/r/a.eml', b: '/r/b.eml', make: (w) => mail(500, w), scroller: '.marxy-mailpage' },
];

/** Where the page scrolls, as a share of its range, and whether it scrolls at all. */
const share = (page, selector) =>
  page.evaluate((s) => {
    const el = s ? document.querySelector(s) : document.scrollingElement;
    const range = el ? el.scrollHeight - el.clientHeight : 0;
    return range > 100 ? el.scrollTop / range : null;
  }, selector);

const shown = (page) => page.evaluate(() => window.__marxyHandle.panes().focused.path());

async function scrollTo(page, selector, wanted) {
  await until(page, (s) => {
    const el = s ? document.querySelector(s) : document.scrollingElement;
    return el !== null && el.scrollHeight - el.clientHeight > 1000;
  }, selector);
  await page.evaluate(
    ({ s, wanted }) => {
      const el = s ? document.querySelector(s) : document.scrollingElement;
      el.scrollTop = wanted * (el.scrollHeight - el.clientHeight);
    },
    { s: selector, wanted },
  );
  // The place is noted a frame after the scroll, and written after a pause (and at once on leaving).
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** The page shows `path` and has come to rest within a few percent of `wanted` of its range. */
const comesTo = (page, selector, path, wanted) =>
  until(page, ({ s, path, wanted }) => {
    if (window.__marxyHandle.panes().focused.path() !== path) return false;
    const el = s ? document.querySelector(s) : document.scrollingElement;
    const range = el ? el.scrollHeight - el.clientHeight : 0;
    return range > 1000 && Math.abs(el.scrollTop / range - wanted) < 0.03;
  }, { s: selector, path, wanted });

for (const kind of KINDS) {
  test(`${kind.name} comes back to its place by Back and Forward`, async () => {
    const files = { '/r/README.md': '# Here\n', [kind.a]: kind.make('first'), [kind.b]: kind.make('second') };
    await withFrame({ files, open: [kind.a] }, async (page, { mod }) => {
      await scrollTo(page, kind.scroller, 0.3);
      assert.ok(Math.abs((await share(page, kind.scroller)) - 0.3) < 0.03, 'the first page was scrolled');
      await page.evaluate((p) => window.__marxyHandle.open(p), kind.b);
      await until(page, (p) => window.__marxyHandle.panes().focused.path() === p, kind.b);
      await scrollTo(page, kind.scroller, 0.7);
      await page.keyboard.press(`${mod}+[`);
      await comesTo(page, kind.scroller, kind.a, 0.3);
      assert.equal(await shown(page), kind.a);
      await page.keyboard.press(`${mod}+]`);
      await comesTo(page, kind.scroller, kind.b, 0.7);
      assert.equal(await shown(page), kind.b);
    });
  });

  test(`${kind.name} is opened again where it was left`, async () => {
    const files = { '/r/README.md': '# Here\n', [kind.a]: kind.make('first') };
    await withFrame({ files, open: [kind.a] }, async (page) => {
      await scrollTo(page, kind.scroller, 0.5);
      await page.evaluate(() => window.__marxyHandle.open('/r/README.md'));
      await until(page, () => window.__marxyHandle.panes().focused.path() === '/r/README.md');
      await page.evaluate((p) => window.__marxyHandle.open(p), kind.a);
      await comesTo(page, kind.scroller, kind.a, 0.5);
    });
  });
}

/** The page grows under the reader, as a frame sized to its page or a picture does after the page is shown. */
const grow = (page, selector) =>
  page.evaluate((s) => {
    const col = document.querySelector(s).firstElementChild;
    const pad = document.createElement('div');
    pad.style.height = '3000px';
    col.append(pad);
  }, selector);

for (const kind of KINDS.filter((k) => k.scroller !== null)) {
  test(`${kind.name} holds its place while the page grows, until the reader scrolls`, async () => {
    const files = { '/r/README.md': '# Here\n', [kind.a]: kind.make('first') };
    await withFrame({ files, open: [kind.a] }, async (page) => {
      await scrollTo(page, kind.scroller, 0.5);
      await page.evaluate(() => window.__marxyHandle.open('/r/README.md'));
      await until(page, () => window.__marxyHandle.panes().focused.path() === '/r/README.md');
      await page.evaluate((p) => window.__marxyHandle.open(p), kind.a);
      await comesTo(page, kind.scroller, kind.a, 0.5);
      // Held: the page grows and the place is the same share of the longer page.
      await grow(page, kind.scroller);
      await until(page, (s) => {
        const el = document.querySelector(s);
        const range = el.scrollHeight - el.clientHeight;
        return Math.abs(el.scrollTop / range - 0.5) < 0.03;
      }, kind.scroller);
      // The reader scrolls: the hold is let go, and the next growth leaves them where they are.
      const at = await page.evaluate((s) => {
        const el = document.querySelector(s);
        el.scrollTop = 1234;
        return el.scrollTop;
      }, kind.scroller);
      await frames(page, 4);
      await grow(page, kind.scroller);
      await frames(page, 6);
      assert.equal(await page.evaluate((s) => document.querySelector(s).scrollTop, kind.scroller), at, 'a reader who scrolled is not pulled back');
    });
  });
}
