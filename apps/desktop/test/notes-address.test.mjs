// Notes panel, a note by address: a note on a sheet's cell is collected as that cell (its address, no lines), and going
// to it opens the file and puts the cursor on the cell instead of leaving the file at its top. Playwright WebKit over the
// memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const SHEET = '/r/levels.csv';
const CELL = ':3#height_m';
const CSV = 'site,height_m,when\nTees,1.42,2026-10-01\nWear,0.97,2026-10-01\nTyne,2.10,2026-10-02\n';
const FILES = {
  [SHEET]: CSV,
  '/r/other.md': '# Other\n',
  '/data/notes.json': `${JSON.stringify({ version: 1, files: { [SHEET]: [{ l0: 0, l1: 0, key: '', text: 'Low reading', address: CELL }] } }, null, 2)}\n`,
};
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
const cur = (page) => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow ?? null);
async function goRow(page, k) {
  await page.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
  await page.waitForFunction(() => document.querySelector('.marxy-drawer').contains(document.activeElement));
  await page.keyboard.press('Home');
  for (let i = 0; i < 40 && (await cur(page)) !== k; i++) await page.keyboard.press('j');
  assert.equal(await cur(page), k);
}

test('y on a note on a cell collects the cell by its address', async () => {
  await withFrame({ files: FILES, open: [SHEET], config: ON }, async (page) => {
    await page.waitForSelector('[data-marxy-reading="table"]');
    await showPanel(page, 'notes');
    await goRow(page, `n|${SHEET}|${CELL}`);
    await page.keyboard.press('y');
    await page.waitForFunction(async () => (await import('/src/tray/tray.ts')).trayPieces().length === 1);
    const piece = await page.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces()[0]);
    assert.equal(piece.address, CELL);
    assert.equal(piece.path, SHEET);
    assert.equal(piece.text, '', 'there are no lines of the file to quote');
  });
});

test('going to a note on a cell puts the cursor on the cell', async () => {
  await withFrame({ files: FILES, open: [SHEET], config: ON }, async (page) => {
    await page.waitForSelector('[data-marxy-reading="table"]');
    await showPanel(page, 'notes');
    await goRow(page, `n|${SHEET}|${CELL}`);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const b = document.querySelector('.marxy-verb-bar');
      return b && !b.hidden && /levels\.csv:3#height_m/.test(b.querySelector('.marxy-verb-bar-where')?.textContent ?? '');
    });
  });
});
