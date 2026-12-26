// Print…: the page in front through the system's print, from the Line, the page's menu and the head's. What prints is what
// Export's PDF prints; Source and the table view, which draw a screen of the file, print all of it, and their place in the
// window is kept; a page a viewer draws prints whole, or the Line says why it does not. Playwright WebKit.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';
import { elapsed, idle } from './support/kit.mjs';
import { allOn, lookOnSheet, onSheet, openExport, over, print } from './support/print.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
const range = (n, f) => [...Array(n)].map((_, i) => f(i + 1));
const demo = (path) => readFileSync(new URL(`../../../fixtures/demo/${path}`, import.meta.url));

const LINES = 4000;
const CODE = '/r/tide.ts';
/** Every tenth line empty, one line far wider than a sheet, and one with a byte that is not UTF-8 and a hidden character. */
const FAR = `// ${'a comment far from the screen '.repeat(12)}end`;
const line = (i) => (i === 3000 ? FAR : i % 10 === 0 ? '' : `  return "tide ${i}"; // why`);
const code = (() => {
  const text = new TextEncoder().encode(range(LINES, line).join('\n'));
  return Buffer.from([...new TextEncoder().encode('// odd: '), 0xe9, ...new TextEncoder().encode('\u202e|\n'), ...text]);
})();

const ROWS = 3000;
const CSV = '/r/long.csv';
const city = (r) => ['Oslo', 'Lima', 'Kyoto'][r % 3];
const sheet = ['id,city,note', ...range(ROWS, (r) => `${r},${city(r)},"order ${r}${r === 1700 ? `\nin two lines ${'W'.repeat(120)}` : ''}"`)].join('\n');

const MD = '/r/notes.md';
const notes = `# Notes\n\n${range(60, (i) => `Some words ${i} here.`).join('\n\n')}\n`;

const open = (page, path, o) => page.evaluate(([p, o]) => window.__marxyHandle.open(p, o), [path, o]);
const source = async (page) => {
  await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
  await page.waitForSelector('.marxy-source-mount:not([hidden]) .cm-line');
};
/** The system's print begins and says no more, however often it is asked. */
const quiet = (page) => page.evaluate(() => (window.print = () => void (window.__prints = (window.__prints ?? 0) + 1)));
const prints = (page) => page.evaluate(() => window.__prints ?? 0);
const begun = async (page, before) => {
  await page.waitForFunction((n) => (window.__prints ?? 0) > n, before);
  await lookOnSheet(page);
};
/** *Print…* by its name in the Line. */
const fromLine = async (page, mod) => {
  const before = await prints(page);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${mod}+KeyK`);
  await page.waitForSelector('#marxy-palette[open]');
  await page.keyboard.type('>print');
  await idle(page);
  await page.locator('#marxy-palette .marxy-palette-row', { has: page.locator('.marxy-palette-title', { hasText: /^Print…$/ }) }).click();
  return before;
};
const command = async (page) => {
  const before = await prints(page);
  await page.evaluate(() => void window.__marxyHandle.commands().find((c) => c.id === 'document.print').run({}));
  await begun(page, before);
};

/** What is on the sheet: each line or row, in order, and what of the app's own is there with it. */
const paper = (page) =>
  page.evaluate(() => window.__onSheet(() => {
    const seen = (q) => [...document.querySelectorAll(q)].filter((el) => el.checkVisibility() && el.getBoundingClientRect().height > 0);
    const pane = '[data-marxy-print-pane]';
    return {
      numbers: seen(`${pane} .marxy-lines-no`).map((el) => Number(el.textContent)),
      lines: seen(`${pane} .marxy-lines-text`).map((el) => el.textContent),
      heights: Math.min(...seen(`${pane} .marxy-lines-row`).map((el) => el.getBoundingClientRect().height)),
      heads: seen(`${pane} thead th`).map((el) => el.textContent),
      rows: seen(`${pane} tbody tr`).map((el) => [...el.cells].map((c) => c.textContent)),
      app: seen('.marxy-find, .marxy-find-rect, .marxy-source-frame, .marxy-table-lens, .marxy-head, .marxy-imgbar, .marxy-divider').map((el) => el.className),
      width: seen(`${pane} .marxy-article`).map((el) => Math.round(el.getBoundingClientRect().width)),
    };
  }));

/** Source or the table in the window: where it is scrolled to, and how much of it is drawn. */
const windowNow = async (page, box) => {
  await idle(page);
  return page.evaluate((box) => ({ top: Math.round(document.querySelector(box).scrollTop), first: [...document.querySelectorAll('.cm-line')].find((l) => l.getBoundingClientRect().bottom > document.querySelector(box).getBoundingClientRect().top + 2)?.textContent, drawn: document.querySelectorAll('.cm-line, .marxy-table-lens-grid tbody tr').length, made: document.querySelectorAll('[data-marxy-paper-whole], [data-marxy-paper-part]').length }), box);
};
/** The system lays the page out for paper while the window stands. */
const onPaper = async (page) => {
  await page.emulateMedia({ media: 'print' });
  await elapsed(page, 300);
  const drawn = await page.evaluate(() => document.querySelectorAll('.cm-line').length);
  await page.emulateMedia({ media: 'screen' });
  await elapsed(page, 700);
  return drawn;
};

test('Source prints every line as it is typed, numbered as the gutter has them, and stays where the reader had it', async () => {
  await withFrame({ files: { [CODE]: code, [MD]: notes }, open: [CODE] }, async (page, { mod }) => {
    await quiet(page);
    await source(page);
    // Typed and not saved, on the second line; then far down the file.
    await page.evaluate(async () => {
      const { activeSourceEditor } = await import('/src/source/editor.ts');
      const { view } = activeSourceEditor();
      view.dispatch({ changes: { from: view.state.doc.line(2).from, insert: 'typed <b>now</b>' } });
      view.scrollDOM.scrollTop = view.scrollDOM.scrollHeight * 0.6;
    });
    const before = await windowNow(page, '.cm-scroller');
    assert.ok(before.top > 1000 && before.drawn < 300, JSON.stringify(before));
    await begun(page, await fromLine(page, mod));
    const seen = await paper(page);
    assert.deepEqual(seen.numbers, range(LINES + 1, (i) => i));
    assert.deepEqual(seen.lines.slice(1), range(LINES, (i) => (i === 1 ? 'typed <b>now</b>' : '') + line(i)));
    assert.match(seen.lines[0], /^\/\/ odd: E9/, 'a byte that is not text is marked');
    assert.ok(seen.lines[0].length > '// odd: E9\u202e|'.length, 'so is a character no one would see');
    assert.ok(seen.heights >= 10, 'an empty line has its height');
    assert.deepEqual(seen.app, []);
    allOn(await onSheet(page), 'A4');
    assert.ok((await page.locator('[data-marxy-paper-whole] .marxy-tok-string').count()) > 3000, 'in its colours, to the end');
    assert.ok((await onPaper(page)) < 300, 'the editor draws none of it');
    await over(page);
    const after = await windowNow(page, '.cm-scroller');
    // The editor may correct its guess of the lines far above: the line at the top is what the reader has.
    assert.deepEqual([after.first, after.made], [before.first, 0]);
    assert.ok(Math.abs(after.top - before.top) < 30, `${after.top}, ${before.top}`);
    // Without the gutter, without the numbers.
    await page.evaluate(() => window.__marxyHandle.commands().find((c) => c.id === 'view.toggle-line-numbers').run({}));
    await page.waitForFunction(() => !document.querySelector('.cm-lineNumbers'));
    await command(page);
    const bare = await paper(page);
    assert.deepEqual([bare.numbers.length, bare.lines.length], [0, LINES + 1]);
  });
});

test('Source of a Markdown file prints in its colours to the end, its fences in theirs, and says how much of a very long one it holds', async () => {
  const fence = (i) => ['```ts', `const tide${i} = "high"; // why`, '```'];
  const part = (i) => [`## Part ${i}`, '', '> quoted `code` and a [link](https://example.org)', '', ...fence(i), '', '- **an item**'];
  const text = ['# Notes', '', ...range(1200, part).flat()];
  await withFrame({ files: { '/r/long.md': `${text.join('\n')}\n` }, open: ['/r/long.md'] }, async (page) => {
    await quiet(page);
    await source(page);
    await page.waitForFunction(() => document.querySelector('.cm-line .marxy-tok-string') !== null);
    /** The first part's lines, each piece of one with its colour: the editor's, or the paper's. */
    const inks = (rows, first, count) => page.evaluate(([rows, first, count]) => window.__onSheet(() => {
      const at = [...document.querySelectorAll(rows)].findIndex((el) => el.textContent === first);
      return [...document.querySelectorAll(rows)].slice(at, at + count).map((line) => {
        const out = [];
        const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const { color, fontWeight } = getComputedStyle(walk.currentNode.parentElement);
          const said = `${color} ${fontWeight}`;
          if (out.at(-1)?.[1] === said) out.at(-1)[0] += walk.currentNode.data;
          else out.push([walk.currentNode.data, said]);
        }
        return out;
      });
    }), [rows, first, count]);
    await command(page);
    const drawn = await inks('.cm-line', '## Part 1', 9);
    const near = await inks('[data-marxy-paper-whole] .marxy-lines-text', '## Part 1', 9);
    assert.ok(new Set(drawn.flat().map(([, ink]) => ink)).size >= 6, JSON.stringify(drawn));
    assert.deepEqual(near, drawn);
    const far = await inks('[data-marxy-paper-whole] .marxy-lines-text', '## Part 1000', 9);
    assert.deepEqual(far.map((l) => l.map(([, ink]) => ink)), near.map((l) => l.map(([, ink]) => ink)));
    const seen = await paper(page);
    assert.equal(seen.lines.length, 10_000);
    assert.equal(await page.textContent('[data-marxy-paper-whole] .marxy-reading-foot'), `The first 10,000 lines of ${(text.length + 1).toLocaleString('en-GB')}; the file open in Source has them all.`);
  });
});

test('the table view prints every row in its order, with its row numbers, and is where the reader had it after', async () => {
  await withFrame({ files: { [CSV]: sheet }, open: [CSV] }, async (page) => {
    await quiet(page);
    await page.evaluate(() => window.__marxyHandle.commands().find((c) => c.id === 'data.table-lens').run({}));
    await page.waitForSelector('.marxy-table-lens-grid td[data-col]');
    await page.evaluate(async () => {
      const { lensOf } = await import('/src/kinds/table-lens.ts');
      const lens = lensOf(window.__marxyHandle.panes().focused);
      await lens.sortBy(1, 'asc');
      document.querySelector('.marxy-table-lens-scroll').scrollTop = 30_000;
    });
    const before = await windowNow(page, '.marxy-table-lens-scroll');
    assert.ok(before.top === 30_000 && before.drawn < 200, JSON.stringify(before));
    await command(page);
    const seen = await paper(page);
    const order = range(ROWS, (r) => r).sort((a, b) => city(a).localeCompare(city(b)) || a - b);
    assert.deepEqual(seen.heads, ['#', 'id', 'city', 'note']);
    assert.deepEqual(seen.rows.map((r) => r.slice(0, 3)), order.map((r) => [String(r), String(r), city(r)]));
    assert.match(seen.rows[order.indexOf(1700)][3], /^order 1700↵in two lines W/);
    assert.deepEqual(seen.app, []);
    allOn(await onSheet(page), 'A4');
    await onPaper(page);
    await over(page);
    assert.deepEqual(await windowNow(page, '.marxy-table-lens-scroll'), before);
    // Export's PDF of the same page is the same print.
    await openExport(page);
    await print(page);
    assert.deepEqual(await paper(page), seen);
    await over(page);
    // The rows never come: a way to stop is offered, and nothing is printed.
    await page.evaluate(async () => {
      const { lensOf } = await import('/src/kinds/table-lens.ts');
      const lens = lensOf(window.__marxyHandle.panes().focused);
      const { still } = lens;
      lens.still = () => ((lens.still = still), new Promise(() => {}));
      window.__prints = 0;
      void window.__marxyHandle.commands().find((c) => c.id === 'document.print').run({});
    });
    await page.waitForSelector('.marxy-notice button:text-is("Stop")');
    assert.match(await page.evaluate(() => window.__marxyHandle.commands().find((c) => c.id === 'document.print').unavailable({})), /still being read.*Stop/, 'asked for again, it says why nothing more begins');
    await page.click('.marxy-notice button:text-is("Stop")');
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((el) => /nothing was printed/.test(el.textContent)));
    assert.equal(await prints(page), 0);
    assert.equal(await page.locator('.marxy-notice button:text-is("Stop")').count(), 0);
    await command(page);
  });
});

test('the page’s menu and the head’s print the page as Export does, without Find’s field, on all of the sheet of one of two panes', async () => {
  await withFrame({ files: { [MD]: notes, [CODE]: code }, open: [MD, CODE] }, async (page, { mod }) => {
    await quiet(page);
    const menu = '.marxy-verb-menu [role="menuitem"]:has(.marxy-verb-menu-title:text-is("Print…"))';
    const first = '[data-marxy-pane="0"]';
    await page.click(`${first} .marxy-article p`);
    await page.keyboard.press(`${mod}+KeyF`);
    await page.waitForSelector('.marxy-find-input');
    await page.keyboard.type('words');
    await page.waitForFunction(() => /60/.test(document.querySelector('.marxy-find-count')?.textContent ?? ''));
    await page.click(`${first} .marxy-article p`, { button: 'right' });
    let before = await prints(page);
    await page.click(menu);
    await begun(page, before);
    assert.ok(await page.locator('.marxy-find').isVisible(), 'Find stays open in the window');
    const seen = await paper(page);
    assert.deepEqual(seen.app, []);
    assert.ok(seen.width[0] > 600, `${seen.width} px of the sheet's 657`);
    const texts = await onSheet(page);
    await over(page);
    await openExport(page);
    await print(page);
    assert.deepEqual(await onSheet(page), texts);
    await over(page);
    // The other pane's head prints that pane, whichever has the focus.
    await page.click('[data-marxy-pane="1"] .marxy-crumbs', { button: 'right' });
    await page.waitForSelector(menu);
    before = await prints(page);
    await page.click(menu);
    await begun(page, before);
    assert.equal(await page.evaluate(() => document.querySelector('[data-marxy-print-pane]').dataset.marxyPane), '1');
  });
});

test('a document, a message and a picture a viewer draws print whole; a page that cannot says why in the Line', async () => {
  const files = {
    '/r/survey.docx': demo('documents/harbour-survey-2026.docx'), '/r/reply.eml': demo('mail/re-gauge-readings.eml'), '/r/low.jpg': demo('images/harbour-at-low-water.jpg'),
    '/r/notice.eml': demo('mail/low-water-notice.eml'), '/r/page.html': '<!doctype html><title>P</title><p>Words</p>', '/r/blob.bin': new Uint8Array([0, 1, 2, 3, 255, 254]), '/r/broken.docx': new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 1, 2]),
    '/r/key.pem': readFileSync(new URL('../../../fixtures/certs/test-only-key.pem', import.meta.url)), [MD]: notes,
  };
  await withFrame({ files, open: [MD] }, async (page, { mod }) => {
    await quiet(page);
    /** The page's own words, or its picture, on the sheet: how far down the last of it is, and what cuts it. */
    const whole = (last) => page.evaluate((last) => window.__onSheet(() => {
      const mount = document.querySelector('[data-marxy-print-pane] .marxy-viewer-mount');
      const el = [...mount.querySelectorAll(last)].filter((x) => x.checkVisibility()).at(-1);
      const box = el.getBoundingClientRect();
      const cut = [];
      for (let at = el.parentElement; at !== document.body; at = at.parentElement) if (getComputedStyle(at).overflowY !== 'visible' && at.getBoundingClientRect().bottom < box.bottom) cut.push(at.className);
      return { bottom: Math.round(box.bottom - mount.getBoundingClientRect().top), width: Math.round(box.width), cut, fixed: getComputedStyle(mount).position, bars: [...mount.querySelectorAll('.marxy-imgbar')].filter((x) => x.checkVisibility()).length };
    }), last);
    for (const [path, last, tall] of [['/r/survey.docx', '.marxy-office-doc > *', 1000], ['/r/reply.eml', '.marxy-mail-text *', 400], ['/r/low.jpg', '.marxy-imgpic', 100]]) {
      await open(page, path);
      await page.waitForSelector(`.marxy-viewer-mount:not([hidden]) ${last.replace(' > *', '')}`);
      await idle(page);
      await command(page);
      const seen = await whole(last);
      assert.ok(seen.bottom > tall, `${path}: ${JSON.stringify(seen)}`);
      assert.ok(seen.width > 0 && seen.width <= 658, `${path}: ${JSON.stringify(seen)}`);
      assert.deepEqual([seen.cut, seen.fixed, seen.bars], [[], 'static', 0], path);
      await over(page);
    }
    const had = await prints(page);
    for (const [path, why, mode] of [['/r/notice.eml', /sealed frame.*Source/], ['/r/page.html', /sealed frame.*Source/], ['/r/blob.bin', /a card about the file/], ['/r/key.pem', /a card about the file/], ['/r/broken.docx', /a card about the file/], ['/r/broken.docx', /its bytes/, 'source']]) {
      await open(page, path);
      await page.evaluate((mode) => window.__marxyHandle.panes().focused.view.setMode(mode), mode ?? 'rendered');
      await page.waitForSelector('.marxy-viewer-mount:not([hidden]) > *');
      if (path === '/r/notice.eml') await page.waitForSelector('.marxy-viewer-mount iframe');
      await page.keyboard.press(`${mod}+KeyK`);
      await page.waitForSelector('#marxy-palette[open]');
      await page.keyboard.type('>print');
      await idle(page);
      assert.match(await page.locator('#marxy-palette .marxy-palette-row[data-marxy-unavailable]', { hasText: 'Print…' }).textContent(), why, path);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#marxy-palette[open]'));
    }
    assert.equal(await prints(page), had);
    // The Source of a page in a frame is text, and prints.
    await open(page, '/r/page.html');
    await source(page);
    await command(page);
    assert.deepEqual((await paper(page)).lines, ['<!doctype html><title>P</title><p>Words</p>']);
  });
});
