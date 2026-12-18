// The explorer in a window too narrow for the Side (where the split is refused, `splitRefusal` in pane/fit.ts; about 950 px
// with a panel beside the page, so 600 px is well inside it): one column of tall rows, the glance a sheet over the page
// that Esc lowers, Enter still opening the file. Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const DIR = '/Users/ada/Narrow';
const files = {
  '/Users/ada/Documents/a.txt': 'plain\n',
  [`${DIR}/a.md`]: '# Alpha\n\nfirst words\n',
  [`${DIR}/b.txt`]: 'bravo text\n',
  [`${DIR}/sub/inner.txt`]: 'deeper\n',
};
const NARROW = { width: 600, height: 800 };
const col = (dir) => `[data-marxy-ex-col="${dir}"]`;
const sheetText = (p) => p.evaluate(() => document.querySelector('.marxy-ex-sheet .marxy-gl-text')?.textContent ?? null);
const visibleCols = (p) =>
  p.evaluate(() => [...document.querySelectorAll('[data-marxy-ex-col]')].filter((c) => c.getBoundingClientRect().width > 0).map((c) => c.getAttribute('data-marxy-ex-col')));

async function atNarrow(p) {
  await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
  await p.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:${DIR}`);
  await p.waitForSelector('[data-marxy-app-page="files"]');
  await p.waitForSelector(`${col(DIR)}[data-marxy-ex-state="ready"] [role="option"]`);
  await p.click(`${col(DIR)} [role="option"]:has-text("a.md")`);
  await p.focus(`${col(DIR)} .marxy-ex-body`);
}
const withNarrow = (fn) => withFrame({ files, open: ['/Users/ada/Documents/a.txt'], viewport: NARROW }, fn);

test('at 600 px the columns are one column of tall rows', async () => {
  await withNarrow(async (p) => {
    await atNarrow(p);
    assert.deepEqual(await visibleCols(p), [DIR], 'only the active column is drawn, across the page');
    const box = await p.evaluate((d) => {
      const c = document.querySelector(`[data-marxy-ex-col="${d}"]`).getBoundingClientRect();
      const r = document.querySelector(`[data-marxy-ex-col="${d}"] [role="option"]`).getBoundingClientRect();
      return { col: c.width, row: r.height, page: document.querySelector('.marxy-ex-cols').getBoundingClientRect().width };
    }, DIR);
    assert.ok(box.col >= box.page - 2, `the column fills the page: ${box.col} of ${box.page}`);
    assert.ok(box.row >= 40, `tall rows: ${box.row}`);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes.length), 1);
  });
});

test('Space raises the sheet over the page, Esc lowers it, and no Side is made', async () => {
  await withNarrow(async (p) => {
    await atNarrow(p);
    await p.keyboard.press('Space');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-sheet .marxy-gl-text'));
    assert.equal(await sheetText(p), '# Alpha\n\nfirst words\n');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes.length), 1, 'the window still has one pane');
    assert.equal(await p.locator('[data-marxy-app-page="glance"]').count(), 0, 'no glance pane');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('.marxy-ex-sheet'));
    await p.waitForFunction((d) => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') === d, DIR);
    // Raised again after being lowered.
    await p.keyboard.press('Space');
    await p.waitForSelector('.marxy-ex-sheet .marxy-gl-text');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => !document.querySelector('.marxy-ex-sheet'));
  });
});

test('the sheet follows the cursor, and Enter lowers it and opens the file', async () => {
  await withNarrow(async (p) => {
    await atNarrow(p);
    await p.keyboard.press('Space');
    await p.waitForSelector('.marxy-ex-sheet .marxy-gl-text');
    await p.keyboard.press('ArrowDown');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-sheet .marxy-gl-text')?.textContent === 'bravo text\n');
    await p.keyboard.press('Enter');
    await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${DIR}/b.txt`);
    assert.equal(await p.locator('.marxy-ex-sheet').count(), 0);
  });
});

test('Enter on a folder shows its column alone, and Left goes back to the one before', async () => {
  await withNarrow(async (p) => {
    await atNarrow(p);
    await p.keyboard.press('ArrowUp');
    await p.waitForFunction((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent === 'sub', DIR);
    await p.keyboard.press('Enter');
    await p.waitForSelector(`${col(`${DIR}/sub`)}[data-marxy-ex-state="ready"] [role="option"]`);
    assert.deepEqual(await visibleCols(p), [`${DIR}/sub`]);
    await p.keyboard.press('ArrowLeft');
    await p.waitForFunction((d) => document.querySelector(`[data-marxy-ex-col="${d}"]`)?.getBoundingClientRect().width > 0, DIR);
    assert.deepEqual(await visibleCols(p), [DIR]);
  });
});

test('in a wide window the glance still opens in the Side', async () => {
  await withFrame({ files, open: ['/Users/ada/Documents/a.txt'] }, async (p) => {
    await atNarrow(p);
    assert.equal((await visibleCols(p)).length > 1, true, 'columns side by side');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    assert.equal(await p.locator('.marxy-ex-sheet').count(), 0);
  });
});
