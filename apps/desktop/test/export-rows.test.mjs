// A page that keeps only the rows near the screen, as a file and on the clipboard: Export's web page and plain text of a
// long CSV and of a big log, and select all then copy, hold every row the reader has, in the order and with the filter or
// the level they see, made a slice at a time. Playwright WebKit.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { fileText, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
const range = (n, f) => [...Array(n)].map((_, i) => f(i + 1));

const ROWS = 5000;
const CSV = '/r/long.csv';
const CITY = ['Oslo', 'Lima', 'Kyoto'];
const row = (r) => [String(r), CITY[r % 3], `<b>${r}</b> & more`];
const HEAD = ['id', 'city', 'note'];
const sheet = [HEAD, ...range(ROWS, row)].map((r) => r.join(',')).join('\n');

const LOG = '/r/big.log';
const LINES = 60_000;
/** Every 500th line an error, and an empty line after every 100th. */
const line = (i) => (i % 100 === 2 ? '' : `2026-12-21 10:00:00 ${i % 500 === 0 ? 'ERROR' : 'INFO'} request <${i}> ${'was answered '.repeat(7)}`);
const log = `${range(LINES, line).join('\n')}\n`;

const rowsShown = (page) => page.waitForSelector('.marxy-article :is(.marxy-reading-table tbody tr[data-marxy-s], .marxy-lines-row)');
const openExport = async (page) => {
  await page.evaluate(() => window.__marxyHandle.commands().find((c) => c.id === 'document.export').run({}));
  await page.waitForSelector('.marxy-drawer [data-marxy-left-row="a:html"]');
};
const press = (page) => page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
/** What Export's form `as` writes to `to`. */
const saved = async (page, as, to) => {
  await page.click(`.marxy-drawer [data-marxy-left-row="a:${as}"] .marxy-l-nm`);
  await page.evaluate((p) => window.__marxyHandle.shell.queueSaveDialog(p), to);
  await press(page);
  await page.waitForFunction((p) => window.__marxyHandle.shell.calls.some((c) => c.method === 'writeFileAtomic' && c.args[0] === p), to);
  return fileText(page, to);
};
/** The web page as a browser reads it: its table's rows, or its lines, and its notes. */
const read = async (page, html) => {
  const reader = await page.context().newPage();
  await reader.setContent(html);
  const seen = await reader.evaluate(() => ({
    rows: [...document.querySelectorAll('tr')].map((tr) => [...tr.cells].map((c) => c.textContent)),
    lines: [...document.querySelectorAll('pre')].map((p) => p.textContent).join('\n'),
    asides: [...document.querySelectorAll('aside')].map((a) => [a.textContent, a.previousElementSibling?.textContent.split('\n').at(-1)]),
    bold: document.querySelectorAll('b').length,
  }));
  await reader.close();
  return seen;
};
/** Select all then the platform's copy, as keys: what went to the clipboard. */
const copied = async (page, mod) => {
  const was = await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length);
  await page.evaluate(() => {
    document.activeElement?.blur();
    getSelection().removeAllRanges();
  });
  await page.keyboard.press(`${mod}+a`);
  await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.kind === 'text');
  await page.keyboard.press(`${mod}+c`);
  await page.waitForFunction((n) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length > n, was);
  return page.evaluate(() => {
    const reps = window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1).args[0];
    return Object.fromEntries(reps.map((r) => [r.type, new TextDecoder().decode(r.bytes)]));
  });
};
const tsv = (rows) => rows.map((r) => r.join('\t')).join('\n');

test('a long CSV is exported and copied whole, in the order and with the filter the reader sees', async () => {
  await withFrame({ files: { [CSV]: sheet }, open: [CSV] }, async (page, { mod }) => {
    await rowsShown(page);
    await openExport(page);
    const all = [HEAD, ...range(ROWS, row)];
    assert.equal(await saved(page, 'text', '/out/all.txt'), `${tsv(all)}\n`);
    assert.deepEqual((await read(page, await saved(page, 'html', '/out/all.html'))).rows, all);
    // High to low, then Lima's alone.
    await page.evaluate(async () => {
      const { rowsViewIn } = await import('/src/view/reading-rows.ts');
      const view = rowsViewIn(document.querySelector('.marxy-article'));
      await view.sortBy(0);
      void view.filter('Lima');
    });
    const seen = [HEAD, ...range(ROWS, (r) => row(ROWS + 1 - r)).filter((r) => r[1] === 'Lima')];
    assert.equal(await saved(page, 'text', '/out/seen.txt'), `${tsv(seen)}\n`);
    const web = await read(page, await saved(page, 'html', '/out/seen.html'));
    assert.deepEqual(web.rows, seen);
    assert.equal(web.bold, 0, 'a cell is text');
    const copy = await copied(page, mod);
    assert.equal(copy['public.utf8-plain-text'], tsv(seen));
    assert.deepEqual((await read(page, copy['public.html'])).rows, seen);
  });
});

test('a big log is exported and copied whole, empty lines too, or the lines its level keeps, each note under its line', async () => {
  await withFrame({ files: { [LOG]: log }, open: [LOG] }, async (page, { mod }) => {
    await rowsShown(page);
    await openExport(page);
    assert.equal(await saved(page, 'text', '/out/all.txt'), log);
    assert.equal(`${(await read(page, await saved(page, 'html', '/out/all.html'))).lines}\n`, log);
    assert.deepEqual(await copied(page, mod), { 'public.utf8-plain-text': log.slice(0, -1) });
    await page.evaluate(async () => {
      const { setLogLevel } = await import('/src/commands/log.ts');
      const { levelOf } = await import('/src/kinds/log-filter.ts');
      await setLogLevel(levelOf('error'));
    });
    const kept = range(LINES / 500, (i) => line(i * 500)).join('\n');
    assert.equal(await saved(page, 'text', '/out/kept.txt'), `${kept}\n`);
    assert.equal((await copied(page, mod))['public.utf8-plain-text'], kept);
    // The first note is on a line the level keeps, the second on one it hides.
    const web = await page.evaluate(async () => {
      const { pageHtml } = await import('/src/export/page.ts');
      return pageHtml(document.querySelector('.marxy-article'), { range: null, folds: 'shown', notes: [{ l0: 999, text: 'look here' }, { l0: 1001, text: 'not here' }], lineOf: () => 0 });
    });
    const page2 = await read(page, web);
    assert.equal(page2.lines, kept);
    assert.deepEqual(page2.asides, [['look here', line(1000)]]);
  });
});

test('while the rows are written the window is given back, and the reader can stop it', async () => {
  await withFrame({ files: { [CSV]: sheet }, open: [CSV] }, async (page) => {
    await rowsShown(page);
    const turns = await page.evaluate(async () => {
      const { pageWords } = await import('/src/export/page.ts');
      const { everyRowIn } = await import('/src/view/every-row.ts');
      const every = everyRowIn(document.querySelector('.marxy-article'));
      const { copyOfRows } = await import('/src/selection/copy-rows.ts');
      let on = true;
      let most = 0;
      let made = 0;
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        most = Math.max(most, made);
        made = 0;
        if (on) port2.postMessage(0);
      };
      port2.postMessage(0);
      // Each row as slow as one of a hundred columns: no run of them may go on past its time.
      await copyOfRows({ ...every, html: (k) => {
        made++;
        for (const t = performance.now(); performance.now() - t < 0.2; );
        return every.html(k);
      } }, 'html');
      on = false;
      return { most, words: (await pageWords(document.querySelector('.marxy-article'), null)).split('\n').length };
    });
    assert.ok(turns.most > 0 && turns.most <= 100, `${turns.most} rows without giving the window back`);
    assert.equal(turns.words, ROWS + 2);
    // The rows never come: the reader stops, nothing is written, and Export is free.
    await openExport(page);
    await page.evaluate(async () => {
      const { rowsViewIn } = await import('/src/view/reading-rows.ts');
      const view = rowsViewIn(document.querySelector('.marxy-article'));
      const { still } = view;
      view.still = () => ((view.still = still), new Promise(() => {}));
    });
    await press(page);
    await page.click('.marxy-drawer .marxy-l-btns button:text-is("Stop")');
    await page.waitForFunction(() => /nothing was exported/.test(document.body.textContent));
    assert.equal(await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'saveDialog').length), 0);
    assert.equal((await read(page, await saved(page, 'html', '/out/then.html'))).rows.length, ROWS + 1);
  });
});

test('select all in big Markdown read as lines takes the whole file for Copy as markdown, not the lines drawn', async () => {
  const MD = '/r/big.md';
  const md = `# One\n\n${range(70_000, (i) => `Paragraph ${i} ${'has some words in it '.repeat(4)}`).join('\n')}\n`;
  await withFrame({ files: { [MD]: md }, open: [MD] }, async (page, { mod }) => {
    await rowsShown(page);
    await page.keyboard.press(`${mod}+a`);
    await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.kind === 'text');
    const src = await page.evaluate(() => window.__marxyHandle.selection.state().selection.src);
    assert.deepEqual(src, { file: MD, start: 0, end: md.length });
  });
});

test('a copy the reader has moved on from does not take the clipboard, and a table says what columns it leaves out', async () => {
  const WIDE = '/r/wide.csv';
  const wide = [range(130, (c) => `c${c}`), range(130, (c) => `v${c}`)].map((r) => r.join(',')).join('\n');
  await withFrame({ files: { [CSV]: sheet, [WIDE]: wide }, open: [CSV] }, async (page, { mod }) => {
    await rowsShown(page);
    await page.evaluate(async () => {
      const { rowsViewIn } = await import('/src/view/reading-rows.ts');
      const view = rowsViewIn(document.querySelector('.marxy-article'));
      const { still } = view;
      view.still = () => new Promise((r) => (window.__letRead = r)).then(still);
    });
    await page.keyboard.press(`${mod}+a`);
    await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.all === true);
    await page.keyboard.press(`${mod}+c`);
    await page.waitForFunction(() => window.__letRead);
    await page.evaluate(() => getSelection().selectAllChildren(document.querySelector('.marxy-article tbody tr[data-marxy-s] td')));
    await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.all === false);
    await page.evaluate(() => window.__letRead());
    await page.waitForFunction(() => /Nothing was copied/.test(document.body.textContent));
    assert.equal(await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length), 0);

    await page.evaluate((p) => window.__marxyHandle.open(p), WIDE);
    await page.waitForFunction(() => document.querySelectorAll('.marxy-article thead th').length === 100);
    await openExport(page);
    const said = 'The first 100 columns of 130; Table view has them all.';
    assert.equal((await saved(page, 'text', '/out/wide.txt')).split('\n').at(-2), said);
    assert.ok((await saved(page, 'html', '/out/wide.html')).includes(`<p>${said}</p>`));
  });
});

test('all of a log that grows while it is copied is copied as it was when the copy began; one cut short or written anew is refused', async () => {
  await withFrame({ files: { [LOG]: log, '/r/other.md': '# Other\n' }, open: [LOG] }, async (page, { mod }) => {
    await rowsShown(page);
    /** Copies all of the log, and has `change` write it anew as soon as its rows are being read, then `away` done: the text copied, or what was said. */
    const copyWhile = (change, away) =>
      page.evaluate(
        async ({ path, change, away }) => {
          const h = window.__marxyHandle;
          const { shell } = h;
          const written = () => shell.calls.filter((c) => c.method === 'clipboardWriteItem');
          const said = () => /Nothing was copied/.test(document.body.textContent);
          const was = written().length;
          const store = h.document();
          const version = store.snapshot().version;
          const before = store.snapshot().buffer.text;
          const frame = () => new Promise((r) => requestAnimationFrame(r));
          const copying = h.commands().find((c) => c.id === 'selection.copy-rich');
          document.activeElement?.blur();
          const { buildAppContext } = await import('/src/selection/bind.ts');
          const done = Promise.resolve(copying.run(buildAppContext(h)));
          await shell.plant(path, new TextEncoder().encode(change === 'grow' ? `${before}one more line\n` : change === 'cut' ? before.slice(0, -5000) : `anew ${before}`));
          shell.emit([{ kind: 'modified', path }]);
          if (away) {
            while (store.snapshot().version === version) await new Promise((r) => setTimeout(r));
            if (away === 'escape') await h.commands().find((c) => c.id === 'selection.clear').run(buildAppContext(h));
            else if (away === 'click') getSelection().removeAllRanges(), document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
            else await h.open(away);
          }
          const early = written().length === was;
          await done;
          const mid = early && store.snapshot().version !== version;
          while (written().length === was && !said()) await frame();
          const item = written()[was];
          return { mid, all: item ? new TextDecoder().decode(item.args[0][0].bytes) === before.replace(/\n$/, '') : null };
        },
        { path: LOG, change, away },
      );
    const selectAll = async () => {
      await page.evaluate(() => {
        document.activeElement?.blur();
        getSelection().removeAllRanges();
      });
      await page.keyboard.press(`${mod}+a`);
      await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.all === true);
    };
    await selectAll();
    assert.deepEqual(await copyWhile('grow'), { mid: true, all: true }, 'a log that grew');
    for (const change of ['cut', 'anew']) {
      await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.textContent === 'Dismiss').forEach((b) => b.click()));
      await selectAll();
      assert.deepEqual(await copyWhile(change), { mid: true, all: null }, `a log ${change}`);
    }
    // A log that grew is still theirs to move on from.
    for (const away of ['escape', 'click', '/r/other.md']) {
      await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.textContent === 'Dismiss').forEach((b) => b.click()));
      await selectAll();
      assert.deepEqual(await copyWhile('grow', away), { mid: true, all: null }, `a log that grew, then ${away}`);
    }
  });
});
