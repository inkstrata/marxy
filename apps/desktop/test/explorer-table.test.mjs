// The column page's table view: `v` and the head's switch, a header to sort by, the folder order by default, rows drawn a
// window at a time, the same keys, → and ← going in and up, the view kept over Back, and names that are hard to draw.
// Playwright WebKit over the memory shell and its made-up computers.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const T = '/Users/ada/T';
const bytes = (n) => 'x'.repeat(n);
const files = {
  [`${T}/a.txt`]: bytes(5),
  [`${T}/b.txt`]: bytes(300),
  [`${T}/Case.txt`]: bytes(10),
  [`${T}/case.txt`]: bytes(10),
  [`${T}/locked.txt`]: bytes(1),
  [`${T}/m.md`]: bytes(1),
  [`${T}/.hid`]: bytes(50),
  [`${T}/sub/inner.txt`]: 'inside\n',
  '/Users/ada/Plain/p.txt': 'p\n',
};
const withTable = (fn) => withFrame({ files, open: [`${T}/a.txt`] }, fn);

const ready = (p, dir) => p.waitForSelector(`[data-marxy-ex-col="${dir}"][data-marxy-ex-state="ready"] [role="option"], [data-marxy-ex-col="${dir}"][data-marxy-ex-state="ready"] [role="row"]`);
const tableReady = (p) => p.waitForSelector('.marxy-ex-tcol[data-marxy-ex-state="ready"] [role="row"].marxy-ex-trow');
const tableNames = (p) => p.evaluate(() => [...document.querySelectorAll('.marxy-ex-tcol [role="row"].marxy-ex-trow .marxy-l-nm')].map((e) => e.textContent));
const tableCursor = (p) => p.evaluate(() => document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm')?.textContent ?? null);
const cells = (p, name) =>
  p.evaluate((n) => {
    const row = [...document.querySelectorAll('.marxy-ex-tcol [role="row"].marxy-ex-trow')].find((r) => r.querySelector('.marxy-l-nm').textContent === n);
    return row ? [...row.querySelectorAll('.marxy-ex-tc')].map((c) => c.textContent) : null;
  }, name);
const sortOf = (p) => p.evaluate(() => [...document.querySelectorAll('.marxy-ex-th')].map((b) => `${b.textContent.replace(/[▴▾]/g, '')}:${b.getAttribute('aria-sort')}`));
const click = async (p, header) => {
  await p.click(`.marxy-ex-th-${header}`);
  await p.waitForFunction((h) => document.querySelector(`.marxy-ex-th-${h}`)?.getAttribute('aria-sort') !== 'none', header);
};
const opened = (p, address) => p.evaluate((a) => window.__marxyHandle.open(a), address);

async function at(p, dir) {
  await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
  await p.evaluate(({ T }) => {
    const shell = window.__marxyHandle.shell;
    shell.deny(`${T}/locked.txt`);
    shell.touch(`${T}/a.txt`, 2_000_000_000_000);
    shell.touch(`${T}/b.txt`, 1_000_000_000_000);
    shell.touch(`${T}/Case.txt`, 3_000_000_000_000);
    shell.touch(`${T}/case.txt`, 3_000_000_000_000);
  }, { T });
  await opened(p, `marxy:files:${dir}`);
  await p.waitForSelector('[data-marxy-app-page="files"]');
  await ready(p, dir);
  await p.focus(`[data-marxy-ex-col="${dir}"] .marxy-ex-body`);
}

test('v turns the folder into a table with its headers, and v again gives the columns back with the cursor on the same row', async () => {
  await withTable(async (p) => {
    await at(p, T);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowDown');
    const row = await p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`).textContent, T);
    assert.equal(row, 'a.txt');
    await p.keyboard.press('v');
    await tableReady(p);
    assert.deepEqual(await sortOf(p), ['Name:ascending', 'Kind:none', 'Size:none', 'Changed:none']);
    assert.deepEqual(await tableNames(p), ['sub', 'a.txt', 'b.txt', 'Case.txt', 'case.txt', 'locked.txt', 'm.md']);
    assert.equal(await tableCursor(p), 'a.txt');
    assert.equal(await p.getAttribute('.marxy-ex-tools button:nth-child(2)', 'aria-pressed'), 'true');
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('[data-marxy-ex-col]')].filter((c) => getComputedStyle(c).display !== 'none').length), 1);
    assert.deepEqual(await cells(p, 'b.txt'), ['text', '300 bytes', (await cells(p, 'b.txt'))[2]]);
    await p.keyboard.press('v');
    await p.waitForFunction(() => !document.querySelector('.marxy-ex-tabular'));
    assert.equal(await p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent, T), 'a.txt');
    // The switch in the head does the same, both ways.
    await p.click('.marxy-ex-tools button:nth-child(2)');
    await tableReady(p);
    assert.equal(await tableCursor(p), 'a.txt');
    await p.click('.marxy-ex-tools button:nth-child(2)');
    await p.waitForFunction(() => !document.querySelector('.marxy-ex-tabular'));
  });
});

test('each header sorts, the same header turns the order round, folders stay first and a missing value is a dash that comes last', async () => {
  await withTable(async (p) => {
    await at(p, T);
    await p.keyboard.press('v');
    await tableReady(p);
    await click(p, 'size');
    assert.deepEqual(await sortOf(p), ['Name:none', 'Kind:none', 'Size:descending', 'Changed:none']);
    assert.deepEqual(await tableNames(p), ['sub', 'b.txt', 'Case.txt', 'case.txt', 'a.txt', 'm.md', 'locked.txt']);
    assert.deepEqual((await cells(p, 'locked.txt')).slice(1), ['\u2014', '\u2014'], 'a size and date the system would not give are dashes');
    assert.equal((await cells(p, 'sub'))[1], '\u2014', 'a folder has no size here');
    await click(p, 'size');
    assert.deepEqual(await tableNames(p), ['sub', 'm.md', 'a.txt', 'Case.txt', 'case.txt', 'b.txt', 'locked.txt']);
    await click(p, 'changed');
    assert.deepEqual(await tableNames(p), ['sub', 'Case.txt', 'case.txt', 'a.txt', 'm.md', 'b.txt', 'locked.txt']);
    await click(p, 'kind');
    assert.deepEqual(await tableNames(p), ['sub', 'm.md', 'a.txt', 'b.txt', 'Case.txt', 'case.txt', 'locked.txt']);
    await click(p, 'name');
    assert.deepEqual(await tableNames(p), ['sub', 'a.txt', 'b.txt', 'Case.txt', 'case.txt', 'locked.txt', 'm.md']);
    await click(p, 'name');
    assert.deepEqual(await sortOf(p), ['Name:descending', 'Kind:none', 'Size:none', 'Changed:none']);
    assert.deepEqual(await tableNames(p), ['sub', 'm.md', 'locked.txt', 'case.txt', 'Case.txt', 'b.txt', 'a.txt']);
  });
});

test('the keys are the columns’ keys: arrows, Home, End, PageDown, and the cursor stays on its row through a sort', async () => {
  await withTable(async (p) => {
    await at(p, T);
    await p.keyboard.press('v');
    await tableReady(p);
    await p.keyboard.press('End');
    assert.equal(await tableCursor(p), 'm.md');
    await p.keyboard.press('Home');
    assert.equal(await tableCursor(p), 'sub');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowDown');
    assert.equal(await tableCursor(p), 'b.txt');
    await click(p, 'size');
    assert.equal(await tableCursor(p), 'b.txt', 'the cursor stays on the file, wherever the sort puts it');
    await p.keyboard.press('ArrowUp');
    assert.equal(await tableCursor(p), 'sub');
    await p.keyboard.press('.');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-tcol'));
    assert.equal(await p.evaluate(() => document.querySelector('.marxy-ex-th-size').getAttribute('aria-sort')), 'descending', 'hiding names keeps the sort');
  });
});

test('a sort after the hidden names are shown or hidden again lists exactly the names the setting shows', async () => {
  await withTable(async (p) => {
    await at(p, T);
    await p.keyboard.press('v');
    await tableReady(p);
    await click(p, 'size');
    assert.deepEqual(await tableNames(p), ['sub', 'b.txt', 'Case.txt', 'case.txt', 'a.txt', 'm.md', 'locked.txt']);
    await p.keyboard.press('.');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-ex-tcol .marxy-l-nm')].some((e) => e.textContent === '.hid'));
    assert.deepEqual(await tableNames(p), ['sub', 'b.txt', '.hid', 'Case.txt', 'case.txt', 'a.txt', 'm.md', 'locked.txt']);
    await click(p, 'name');
    assert.deepEqual(await tableNames(p), ['sub', '.hid', 'a.txt', 'b.txt', 'Case.txt', 'case.txt', 'locked.txt', 'm.md']);
    await p.keyboard.press('.');
    await p.waitForFunction(() => ![...document.querySelectorAll('.marxy-ex-tcol .marxy-l-nm')].some((e) => e.textContent === '.hid'));
    await p.click('.marxy-ex-th-name');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-th-name')?.getAttribute('aria-sort') === 'descending');
    assert.deepEqual(await tableNames(p), ['sub', 'm.md', 'locked.txt', 'case.txt', 'Case.txt', 'b.txt', 'a.txt']);
  });
});

test('→ or Enter on a folder goes into it, ← goes up with the cursor on the folder left, and ← from a root gives the columns back', async () => {
  await withTable(async (p) => {
    await at(p, T);
    await p.keyboard.press('v');
    await tableReady(p);
    await p.keyboard.press('ArrowDown');
    assert.equal(await tableCursor(p), 'sub');
    await p.keyboard.press('ArrowRight');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm')?.textContent === 'inner.txt');
    assert.deepEqual(await tableNames(p), ['inner.txt']);
    assert.equal(await p.evaluate(() => document.querySelector('.marxy-ex-here').textContent), 'sub');
    await p.keyboard.press('ArrowLeft');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm')?.textContent === 'sub');
    assert.equal(await p.evaluate(() => document.querySelector('.marxy-ex-here').textContent), 'T');
    await p.keyboard.press('Enter');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm')?.textContent === 'inner.txt');
    for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowLeft');
    await p.waitForFunction(() => !document.querySelector('.marxy-ex-tabular'));
  });
});

test('Enter on a file opens it and Back finds the table again, sorted as it was', async () => {
  await withTable(async (p) => {
    await at(p, T);
    await p.keyboard.press('v');
    await tableReady(p);
    await click(p, 'size');
    for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowDown');
    assert.equal(await tableCursor(p), 'Case.txt');
    await p.keyboard.press('Enter');
    await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${T}/Case.txt`);
    await p.keyboard.press('Alt+ArrowLeft');
    await tableReady(p);
    assert.deepEqual(await sortOf(p), ['Name:none', 'Kind:none', 'Size:descending', 'Changed:none']);
    assert.deepEqual((await tableNames(p)).slice(0, 3), ['sub', 'b.txt', 'Case.txt']);
  });
});

test('Back to a table finds the cursor on its row and the hidden names still shown', async () => {
  await withTable(async (p) => {
    await at(p, T);
    await p.keyboard.press('v');
    await tableReady(p);
    await p.keyboard.press('.');
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-ex-tcol .marxy-l-nm')].some((e) => e.textContent === '.hid'));
    await p.evaluate(() => [...document.querySelectorAll('.marxy-ex-tcol [role="row"].marxy-ex-trow')].find((r) => r.querySelector('.marxy-l-nm').textContent === 'm.md').click());
    await p.waitForFunction(() => document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm')?.textContent === 'm.md');
    await p.keyboard.press('Enter');
    await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${T}/m.md`);
    await p.keyboard.press('Alt+ArrowLeft');
    await tableReady(p);
    await p.waitForFunction(() => document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm')?.textContent === 'm.md');
    assert.ok((await tableNames(p)).includes('.hid'));
    assert.equal(await p.getAttribute('.marxy-ex-tools button[aria-pressed]:has-text("Hidden")', 'aria-pressed'), 'true');
  });
});

test('a folder of 100,000 names is a table that keeps a few dozen rows in the page, before and after a sort and at the end', async () => {
  await withTable(async (p) => {
    await p.evaluate(() => {
      const shell = window.__marxyHandle.shell;
      for (let i = 0; i < 100_050; i++) shell.plant(`/big/f${i}.txt`, new Uint8Array(i % 7));
    });
    await at(p, '/big');
    await p.keyboard.press('v');
    await tableReady(p);
    const drawn = () => p.evaluate(() => document.querySelectorAll('.marxy-ex-tcol [role="row"].marxy-ex-trow').length);
    assert.ok((await drawn()) > 0 && (await drawn()) < 120, `rows in the page: ${await drawn()}`);
    await click(p, 'size');
    assert.ok((await drawn()) < 120, `rows after a sort: ${await drawn()}`);
    await p.keyboard.press('End');
    assert.ok((await drawn()) < 120, `rows after End: ${await drawn()}`);
    assert.match(await p.textContent('.marxy-ex-tcol .marxy-ex-note'), /the first 100,000 of 100,050/);
    // A key moves the cursor without sorting again: the listing is the one sorted when the header was clicked.
    const before = await p.evaluate(() => document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm')?.textContent);
    await p.keyboard.press('ArrowUp');
    assert.notEqual(await tableCursor(p), before);
  });
});

test('hard names: a very long one, right-to-left, combining marks and case twins draw as one row each, and the cells stay in place', async () => {
  const dir = '/Users/ada/Hard';
  const hard = ['L'.repeat(300) + '.txt', 'שלום עולם.txt', 'e\u0301-combined.txt', 'ا\u064E\u0651.txt', 'Twin.txt', 'twin.txt', 'TWIN.txt'];
  await withFrame({ files: { ...files, ...Object.fromEntries(hard.map((n) => [`${dir}/${n}`, 'x'])) }, open: [`${T}/a.txt`] }, async (p) => {
    await at(p, dir);
    await p.keyboard.press('v');
    await tableReady(p);
    assert.deepEqual((await tableNames(p)).slice().sort(), hard.slice().sort());
    const geometry = await p.evaluate(() => {
      const rows = [...document.querySelectorAll('.marxy-ex-tcol [role="row"].marxy-ex-trow')];
      const edge = rows[0].getBoundingClientRect();
      return {
        heights: new Set(rows.map((r) => Math.round(r.getBoundingClientRect().height))).size,
        kindLefts: new Set(rows.map((r) => Math.round(r.querySelector('.marxy-ex-tc-kind').getBoundingClientRect().left))).size,
        inside: rows.every((r) => r.querySelector('.marxy-ex-tc-changed').getBoundingClientRect().right <= edge.right + 1),
        titled: rows.every((r) => r.title === r.querySelector('.marxy-l-nm').textContent),
      };
    });
    assert.deepEqual(geometry, { heights: 1, kindLefts: 1, inside: true, titled: true });
    // The case twins keep the folder order's own order under every header, and a sort never loses or doubles a name.
    for (const header of ['kind', 'size', 'changed', 'name']) {
      await click(p, header);
      assert.deepEqual((await tableNames(p)).slice().sort(), hard.slice().sort(), header);
    }
  });
});

test('an entry that vanishes while the table is sorted leaves the table standing: a folder gone says so, and ← goes up', async () => {
  await withTable(async (p) => {
    // The window is behind: the page does not look again by itself, so the row outlives its folder.
    await p.evaluate(() => { document.hasFocus = () => false; });
    await p.evaluate(() => { window.__marxyHandle.shell.plant('/Users/ada/Vanish/gone/x.txt', new Uint8Array(1)); window.__marxyHandle.shell.plant('/Users/ada/Vanish/keep.txt', new Uint8Array(1)); });
    await at(p, '/Users/ada/Vanish');
    await p.keyboard.press('v');
    await tableReady(p);
    await click(p, 'size');
    await p.keyboard.press('ArrowDown');
    assert.equal(await tableCursor(p), 'gone');
    await p.evaluate(() => window.__marxyHandle.shell.remove('/Users/ada/Vanish/gone/x.txt'));
    await p.keyboard.press('Enter');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-tcol')?.getAttribute('data-marxy-ex-state') !== 'ready' || document.querySelector('.marxy-ex-tcol .marxy-ex-say'));
    assert.equal(await p.evaluate(() => document.querySelector('.marxy-ex-tcol .marxy-ex-say') !== null), true);
    await p.keyboard.press('ArrowLeft');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-here')?.textContent === 'Vanish');
    await tableReady(p);
    assert.deepEqual(await sortOf(p), ['Name:none', 'Kind:none', 'Size:descending', 'Changed:none']);
  });
});

test('v on This computer says a folder is needed first and stays in columns', async () => {
  await withTable(async (p) => {
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await opened(p, 'marxy:files');
    await p.waitForSelector('[data-marxy-app-page="files"] [role="option"]');
    await p.focus('[data-marxy-ex-col=""] .marxy-ex-body');
    await p.keyboard.press('v');
    assert.equal(await p.evaluate(() => document.querySelector('.marxy-ex-tabular') === null), true);
    assert.equal(await p.getAttribute('.marxy-ex-tools button:nth-child(2)', 'aria-pressed'), 'false');
  });
});

test('Metadata follows the table’s cursor, in a folder and through a sort, as it follows the columns’', async () => {
  await withTable(async (p) => {
    await at(p, T);
    await p.keyboard.press('v');
    await tableReady(p);
    await showPanel(p, 'metadata');
    await p.focus('.marxy-ex-tcol .marxy-ex-body');
    const BODY = '.marxy-drawer .marxy-l-body[data-marxy-left="metadata"]';
    const named = (n) => p.waitForFunction(([sel, name]) => document.querySelector(`${sel} .marxy-l-hero .marxy-l-k1`)?.textContent === name, [BODY, n]);
    await p.keyboard.press('ArrowDown');
    await named('sub');
    await p.keyboard.press('ArrowDown');
    await named('a.txt');
    await click(p, 'size');
    await p.keyboard.press('ArrowDown');
    await named('m.md');
  });
});
