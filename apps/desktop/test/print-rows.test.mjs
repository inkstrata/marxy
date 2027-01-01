// A page that keeps only the rows near the screen, on paper: a long CSV and a big log print every row the reader has, in
// the order and with the filter they see, up to a bound the paper names; the window shows none of it, and is as it was
// when the print is over, cancelled, or followed by another. Playwright WebKit.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';
import { elapsed } from './support/kit.mjs';
import { allOn, lookOnSheet, onSheet, openExport, over, print } from './support/print.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
const range = (n, f) => [...Array(n)].map((_, i) => f(i + 1));

const ROWS = 3000;
const CSV = '/r/long.csv';
/** A word wider than any on the screen, in a row far from it. */
const FAR = `far${'W'.repeat(90)}`;
const sheet = (rows) => ['id,city,note', ...range(rows, (r) => `${r},${['Oslo', 'Lima', 'Kyoto'][r % 3]},${r === 1700 ? FAR : `order ${r}`}`)].join('\n');
const opened = (page) => page.waitForSelector('.marxy-article .marxy-reading-table tbody tr[data-marxy-s]');

/** The first cell of every row, or the number of every line, on the sheet; the heads; and the line under them. */
const paper = (page) =>
  page.evaluate(() => window.__onSheet(() => {
    const seen = (q) => [...document.querySelectorAll(`[data-marxy-print-pane] .marxy-article ${q}`)].filter((el) => el.checkVisibility() && el.getBoundingClientRect().height > 0);
    return {
      rows: seen(':is(tbody tr > td:first-child, .marxy-lines-no)').map((el) => Number(el.textContent)),
      heads: seen('thead th').map((el) => el.textContent),
      more: seen('.marxy-reading-foot').map((el) => el.textContent).filter((t) => t.startsWith('The first')),
    };
  }));

/** The page in the window: whether it is, element for element, the one first looked at, its place, the reader's selection, and the rows a reader could see. */
const windowNow = (page) =>
  page.evaluate(async () => {
    // What a change of layout sets going (a scroll, rows drawn for it) has happened.
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
    const sel = getSelection();
    const rows = [...document.querySelectorAll('.marxy-article :is(tbody tr, .marxy-lines-row)')].filter((el) => el.checkVisibility());
    const article = document.querySelector('.marxy-article');
    window.__first ??= article.cloneNode(true);
    return { same: article.isEqualNode(window.__first), top: document.scrollingElement.scrollTop, height: document.scrollingElement.scrollHeight, selected: sel.toString(), rows: rows.length, sheets: document.adoptedStyleSheets.length };
  });

/** The system lays the page out for paper while the window stands, for longer than the view takes to follow a change of width. */
const onPaper = async (page) => {
  await page.emulateMedia({ media: 'print' });
  await windowNow(page);
  await elapsed(page, 250);
  await page.emulateMedia({ media: 'screen' });
  await windowNow(page);
  await elapsed(page, 250);
};

test('a long sheet prints every row, as wide as its widest needs, and the window stays as it was', async () => {
  await withFrame({ files: { [CSV]: sheet(ROWS) }, open: [CSV] }, async (page) => {
    await opened(page);
    await openExport(page);
    // Far down the page, with a cell's words selected.
    await page.evaluate(async () => {
      document.scrollingElement.scrollTop = document.scrollingElement.scrollHeight * 0.8;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const rows = document.querySelectorAll('.marxy-article tbody tr[data-marxy-s]');
      getSelection().selectAllChildren(rows[Math.floor(rows.length / 2)].cells[1]);
    });
    const before = await windowNow(page);
    assert.ok(before.rows < 200 && before.selected !== '', `${before.rows} rows on the page`);
    await print(page);
    const during = await windowNow(page);
    assert.deepEqual([during.top, during.height, during.selected, during.rows], [before.top, before.height, before.selected, before.rows], 'the window shows nothing of the print');
    // The system lays the page out for paper while the window stands.
    await onPaper(page);
    // A print done or cancelled ends alike.
    await over(page);
    assert.deepEqual(await windowNow(page), before, 'the reader is where they were');
    await print(page);
    const seen = await paper(page);
    assert.deepEqual(seen.rows, range(ROWS, (r) => r));
    assert.deepEqual(seen.heads, ['id', 'city', 'note']);
    assert.deepEqual(seen.more, []);
    const texts = await onSheet(page);
    allOn(texts, 'A4');
    assert.ok(texts.texts.some((t) => t.text === FAR), 'the widest word is on the paper');
  });
});

test('a sorted, filtered sheet prints as the reader sees it, and a print after one that never ended is its own', async () => {
  await withFrame({ files: { [CSV]: sheet(ROWS) }, open: [CSV] }, async (page) => {
    await opened(page);
    await openExport(page);
    await page.evaluate(async () => {
      const { rowsViewIn } = await import('/src/view/reading-rows.ts');
      await rowsViewIn(document.querySelector('.marxy-article')).sortBy(0);
    });
    await print(page);
    await print(page);
    assert.deepEqual((await paper(page)).rows, range(ROWS, (r) => ROWS + 1 - r), 'high to low, each row once');
    await page.evaluate(async () => {
      const { rowsViewIn } = await import('/src/view/reading-rows.ts');
      await rowsViewIn(document.querySelector('.marxy-article')).filter('Lima');
    });
    await print(page);
    assert.deepEqual((await paper(page)).rows, range(ROWS, (r) => ROWS + 1 - r).filter((r) => r % 3 === 1));
    await over(page);
    assert.equal(await page.evaluate(() => document.querySelectorAll('[data-marxy-paper-whole], [data-marxy-paper-part]').length), 0);
  });
});

test('a print pressed while the rows are still being read or sorted waits for them, and past the bound the paper says how many there are', async () => {
  await withFrame({ files: { [CSV]: sheet(ROWS), '/r/longer.csv': sheet(200_000) }, open: [CSV] }, async (page) => {
    await opened(page);
    await openExport(page);
    await page.evaluate(() => void window.__marxyHandle.open('/r/longer.csv'));
    await page.waitForFunction(() => /^Reading the rows/.test(document.querySelector('[data-marxy-rows-note]')?.textContent ?? ''));
    await print(page);
    const seen = await paper(page);
    assert.deepEqual(seen.rows, range(10_000, (r) => r));
    assert.deepEqual(seen.more, ['The first 10,000 rows of 200,000; the file open in Read has them all.']);
    await over(page);
    // Pressed while a sort is under way: the paper is in the order asked for.
    await page.evaluate(async () => {
      const { rowsViewIn } = await import('/src/view/reading-rows.ts');
      void rowsViewIn(document.querySelector('.marxy-article')).sortBy(0);
    });
    await print(page);
    assert.deepEqual((await paper(page)).rows, range(10_000, (r) => 200_001 - r));
    await over(page);
    // Pressed again, and another file has come to the pane by the time its rows are read: neither is printed, and Export
    // is free for the next.
    await page.evaluate(async () => {
      const { rowsViewIn } = await import('/src/view/reading-rows.ts');
      const view = rowsViewIn(document.querySelector('.marxy-article'));
      const { still } = view;
      let there;
      const moved = new Promise((r) => (there = r));
      view.still = () => moved.then(still);
      document.querySelector('.marxy-drawer .marxy-l-btns .marxy-l-pri').click();
      await window.__marxyHandle.open('/r/long.csv');
      there();
    });
    await page.waitForFunction(() => /longer\.csv is not printed/.test(document.body.textContent));
    assert.equal(await page.evaluate(() => window.__prints), 2);
    await print(page);
    assert.deepEqual((await paper(page)).rows, range(ROWS, (r) => r));
  });
});

test('a file written again while a print waits for its rows is printed whole, as it is now; a wait can be stopped', async () => {
  const again = sheet(150_000).replaceAll('Kyoto', 'Quito');
  await withFrame({ files: { [CSV]: sheet(ROWS) }, open: [CSV] }, async (page) => {
    await opened(page);
    await openExport(page);
    await page.evaluate(async ([path, text]) => {
      const { rowsViewIn } = await import('/src/view/reading-rows.ts');
      const { shell } = window.__marxyHandle;
      // The page as it is while its rows are read: they are not all known before the file is written again.
      const view = rowsViewIn(document.querySelector('.marxy-article'));
      const { destroy } = view;
      view.still = () => new Promise((gone) => (view.destroy = () => (destroy(), gone())));
      document.querySelector('.marxy-drawer .marxy-l-btns .marxy-l-pri').click();
      await shell.writeFileAtomic(path, new TextEncoder().encode(text));
      shell.emit([{ kind: 'modified', path }]);
    }, [CSV, again]);
    await page.waitForFunction(() => window.__prints === 1);
    await lookOnSheet(page);
    const seen = await paper(page);
    assert.deepEqual(seen.rows, range(10_000, (r) => r));
    assert.deepEqual(seen.more, ['The first 10,000 rows of 150,000; the file open in Read has them all.']);
    assert.match(await page.textContent('[data-marxy-paper-whole] tr:nth-child(2)'), /Quito/);
    await over(page);
    // The rows never come: the reader stops the wait, nothing is printed, and Export is free.
    await page.evaluate(async () => {
      const { rowsViewIn } = await import('/src/view/reading-rows.ts');
      const view = rowsViewIn(document.querySelector('.marxy-article'));
      const { still } = view;
      view.still = () => ((view.still = still), new Promise(() => {}));
    });
    await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
    await page.click('.marxy-drawer .marxy-l-btns button:text-is("Stop")');
    await page.waitForFunction(() => /nothing was printed/.test(document.body.textContent));
    assert.equal(await page.evaluate(() => window.__prints), 1);
    await print(page);
    assert.equal((await paper(page)).rows.length, 10_000);
  });
});

test('a page of prose is where the reader had it after a print, one written again on paper too, and a place asked for meanwhile is gone to then', async () => {
  const MD = '/r/long.md';
  const text = range(900, (i) => (i % 9 ? `Paragraph ${i} ${'some words that wrap on the page and more of them '.repeat(6)}` : `## Part ${i}`)).join('\n\n');
  await withFrame({ files: { [MD]: text }, open: [MD] }, async (page) => {
    await page.waitForFunction(() => document.querySelectorAll('.marxy-article > *').length === 900);
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.typeset().done);
    await openExport(page);
    const lines = () => page.evaluate(() => {
      const el = [...document.querySelectorAll('.marxy-article > p')].find((p) => p.getBoundingClientRect().bottom > 0);
      return { top: document.scrollingElement.scrollTop, height: document.scrollingElement.scrollHeight, first: el.textContent.slice(0, 14), at: el.getBoundingClientRect().top };
    });
    await page.evaluate(() => (document.scrollingElement.scrollTop = document.scrollingElement.scrollHeight * 0.7));
    await windowNow(page);
    await elapsed(page, 400);
    const before = await lines();
    await print(page);
    await onPaper(page);
    await over(page);
    await windowNow(page);
    assert.deepEqual(await lines(), before);
    // Written again while the page is on paper, its lines are as long in the window as they were.
    const broken = () => page.evaluate(() => {
      const el = [...document.querySelectorAll('.marxy-article > p')].find((p) => p.getBoundingClientRect().bottom > 0);
      return { first: el.textContent.slice(0, 14), breaks: el.querySelectorAll('.marxy-lb').length };
    });
    const set = await broken();
    assert.ok(set.breaks > 0, 'the first line on the screen is of a paragraph the typesetter set');
    await print(page);
    await page.emulateMedia({ media: 'print' });
    await windowNow(page);
    // Where WebKit takes the window for paper, in any engine.
    await page.evaluate(() => (document.scrollingElement.scrollTop = 0));
    await windowNow(page);
    await page.evaluate(async ([path, text]) => {
      const { shell } = window.__marxyHandle;
      await shell.writeFileAtomic(path, new TextEncoder().encode(text));
      shell.emit([{ kind: 'modified', path }]);
    }, [MD, `${text}\n\nWritten since.\n`]);
    await page.waitForFunction(() => document.querySelector('.marxy-article').textContent.includes('Written since.'));
    await elapsed(page, 250);
    await page.emulateMedia({ media: 'screen' });
    await over(page);
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.typeset().done);
    await elapsed(page, 400);
    assert.deepEqual(await broken(), set);
    // A heading gone to while the page is on paper.
    const byte = new TextEncoder().encode(text.slice(0, text.indexOf('## Part 450'))).length;
    await print(page);
    await page.emulateMedia({ media: 'print' });
    await windowNow(page);
    await page.evaluate(([path, at]) => window.__marxyHandle.open(path, { at }), [MD, byte]);
    await page.emulateMedia({ media: 'screen' });
    await over(page);
    await page.waitForFunction(() => {
      const el = [...document.querySelectorAll('.marxy-article > h2')].find((h) => h.textContent === 'Part 450');
      const box = el?.getBoundingClientRect();
      return box && box.top >= 0 && box.bottom <= innerHeight;
    });
  });
});

test('a big log prints its lines, those a level keeps, and says how many there are', async () => {
  const LINES = 60_000;
  const LOG = '/r/big.log';
  const text = range(LINES, (i) => `2026-12-21 10:00:00 ${i % 500 === 0 ? 'ERROR' : 'INFO'} request ${i} ${'was answered '.repeat(6)}`).join('\n');
  await withFrame({ files: { [LOG]: text }, open: [LOG] }, async (page) => {
    await page.waitForSelector('.marxy-article .marxy-lines-row');
    await openExport(page);
    await page.evaluate(() => (document.scrollingElement.scrollTop = document.scrollingElement.scrollHeight * 0.8));
    const before = await windowNow(page);
    assert.ok(before.top > 100_000, `${before.top} px down the page`);
    await print(page);
    await onPaper(page);
    await over(page);
    assert.deepEqual(await windowNow(page), before, 'the reader is where they were');
    await print(page);
    const whole = await paper(page);
    assert.ok(whole.rows.length > 5000, `${whole.rows.length} lines`);
    assert.deepEqual(whole.rows, range(whole.rows.length, (i) => i));
    assert.deepEqual(whole.more, [`The first ${whole.rows.length.toLocaleString('en-GB')} lines of 60,000; the file open in Read has them all.`]);
    await over(page);
    await page.evaluate(async () => {
      const { setLogLevel } = await import('/src/commands/log.ts');
      const { levelOf } = await import('/src/kinds/log-filter.ts');
      await setLogLevel(levelOf('error'));
    });
    await print(page);
    const kept = await paper(page);
    assert.deepEqual(kept.rows, range(LINES / 500, (i) => i * 500));
    assert.deepEqual(kept.more, []);
  });
});

test('a log that grows while it is on paper is where the reader had it, or at its new end if they were at the end', async () => {
  const LOG = '/r/grows.log';
  let text = `${range(60_000, (i) => `2026-12-21 10:00:00 INFO request ${i} ${'was answered '.repeat(6)}`).join('\n')}\n`;
  await withFrame({ files: { [LOG]: text }, open: [LOG] }, async (page) => {
    await page.waitForSelector('.marxy-article .marxy-lines-row');
    await openExport(page);
    const grows = async (share) => {
      await page.evaluate((n) => (document.scrollingElement.scrollTop = document.scrollingElement.scrollHeight * n), share);
      await windowNow(page);
      const look = () => page.evaluate(() => {
        const sc = document.scrollingElement;
        const row = [...document.querySelectorAll('.marxy-article .marxy-lines-row')].find((r) => r.getBoundingClientRect().bottom > 0);
        return { first: Number(row.querySelector('.marxy-lines-no').textContent), toEnd: Math.round(sc.scrollHeight - sc.clientHeight - sc.scrollTop) };
      });
      const before = await look();
      await print(page);
      await page.emulateMedia({ media: 'print' });
      // Where WebKit takes the window for paper, in any engine.
      await page.evaluate(() => (document.scrollingElement.scrollTop = 0));
      await windowNow(page);
      text += `${range(100, (i) => `2026-12-21 10:00:01 INFO later ${i}`).join('\n')}\n`;
      await page.evaluate(async ([path, text]) => {
        const { shell } = window.__marxyHandle;
        await shell.writeFileAtomic(path, new TextEncoder().encode(text));
        shell.emit([{ kind: 'modified', path }]);
        while (window.__marxyHandle.panes().focused.content.store().snapshot().buffer.bytes.length !== text.length) await new Promise((r) => setTimeout(r, 50));
      }, [LOG, text]);
      await elapsed(page, 250);
      await page.emulateMedia({ media: 'screen' });
      await over(page);
      await windowNow(page);
      await elapsed(page, 400);
      return [before, await look()];
    };
    const [was, now] = await grows(0.5);
    assert.ok(was.first > 10_000, `line ${was.first}`);
    assert.equal(now.first, was.first);
    const [end, after] = await grows(1);
    assert.ok(end.toEnd <= 2 && after.toEnd <= 2, JSON.stringify([end, after]));
    assert.ok(after.first > end.first, 'the end is the new one');
  });
});
