// Kits, in the drawer: every kit in the rail's order, opened by a right-click on the rail or from the Line. A move is made
// on the rail at once and written to config.toml's `rail` a moment after; Space takes a kit off the rail, `-` puts a rule
// above it, `s` switches an optional kit, `0` puts Marxy's order back. A `rail` written by hand is what Kits shows.
// Settings sends the reader here: its Rail row and a kit's proposal are links to Kits, not controls of their own.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const FILES = { '/r/notes.md': '# Notes\n\nThe notes file.\n' };
const NOTES = '/r/notes.md';

/** The rail top to bottom: button ids, with `|` for each rule between groups. */
const railNow = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.marxy-rail > .marxy-l-rb, .marxy-rail > .marxy-l-rule')].map((e) => (e.classList.contains('marxy-l-rule') ? '|' : e.dataset.marxyLeft)).join(' '),
  );
/** Kits' rows top to bottom, a section's head as `[Head]` and a rule as `|`. */
const listNow = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.marxy-kits > *')]
      .map((e) => (e.classList.contains('marxy-kits-head') ? `[${e.firstChild.textContent}]` : e.classList.contains('marxy-kits-rule') ? '|' : e.dataset.marxyKit ?? null))
      .filter(Boolean)
      .join(' '),
  );
const configText = (page) =>
  page.evaluate(async () => {
    const shell = window.__marxyHandle.shell;
    try {
      return new TextDecoder().decode(await shell.readFile((await shell.configPaths()).config));
    } catch {
      return '';
    }
  });
const railLine = async (page) => (await configText(page)).split('\n').find((l) => l.startsWith('rail')) ?? null;
/** Waits until config.toml's text passes `ok`, as the write lands a moment after the change. */
async function configUntil(page, ok) {
  for (let i = 0; i < 100; i++) {
    if (ok(await configText(page))) return;
    await page.waitForTimeout(50);
  }
  assert.fail(`config.toml never came to the expected text: ${JSON.stringify(await configText(page))}`);
}

async function openKits(page) {
  await page.click('.marxy-rail .marxy-l-rb[data-marxy-left="places"]', { button: 'right' });
  await page.locator('[role="menu"]').getByText('Arrange the rail…').click();
  await page.waitForSelector('.marxy-kits:focus');
}

test('a right-click on the rail opens Kits: every kit, in the rail\'s order, by section', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await openKits(page);
    assert.equal(
      await listNow(page),
      '[On the rail] places | metadata outline links | search transforms | export versions [Switched off] notes [At the foot] look settings [Without a button] clip kits',
    );
    assert.equal(await page.locator('.marxy-kits-row[data-marxy-kit="places"] .marxy-kits-key').textContent(), 'Alt+1');
    assert.equal(await page.locator('.marxy-kits-row[data-marxy-kit="versions"] .marxy-kits-lit').allTextContents().then((m) => m.join('')), 'RDP');
  });
});

test('Alt+Down moves a kit on the rail at once and writes rail once the moves stop; the rules stay put', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await openKits(page);
    await page.keyboard.press('Alt+ArrowDown');
    await page.keyboard.press('Alt+ArrowDown');
    assert.equal(await railNow(page), 'metadata | outline places links | search transforms | export versions look settings', 'the rail moved with the list');
    await page.waitForFunction(() => document.querySelector('.marxy-kits-row[data-marxy-kit="places"] .marxy-kits-key s')?.textContent === 'Alt+2');
    await configUntil(page, (text) => /^rail = /m.test(text));
    assert.equal(await railLine(page), 'rail = ["metadata", "-", "outline", "places", "links", "-", "search", "transforms", "-", "export", "versions", "-", "notes"]');
    // Alt+3 now shows Places, by its new place.
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('Alt+Digit3');
    await page.waitForFunction(() => window.__marxyHandle.frame().left.shown() === 'places');
  });
});

test('Space takes a kit off the rail and puts it back at the end; a rule comes and goes with -', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await openKits(page);
    await page.keyboard.press('Space');
    assert.equal(await railNow(page), 'metadata outline links | search transforms | export versions look settings');
    assert.match(await listNow(page), /\[Not on the rail\] places/);
    // The cursor stays on Places, now not on the rail: Space puts it back, last.
    await page.keyboard.press('Space');
    assert.equal(await railNow(page), 'metadata outline links | search transforms | export versions places look settings', 'back at the end of the last group');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Minus');
    assert.equal(await railNow(page), 'metadata | outline links | search transforms | export versions places look settings');
    await configUntil(page, (text) => text.includes('rail = ["metadata", "-", "outline"'));
  });
});

test('0 puts Marxy\'s order back and takes rail out of config.toml', async () => {
  await withFrame({ files: FILES, open: [NOTES], config: 'rail = ["search", "-", "places"]\n' }, async (page) => {
    await openKits(page);
    assert.match(await listNow(page), /^\[On the rail\] search \| places \[Not on the rail\] metadata outline links transforms export versions/, 'the hand-written rail, as written');
    await page.keyboard.press('Digit0');
    await page.waitForFunction(() => document.querySelectorAll('.marxy-rail > .marxy-l-rb').length === 10);
    assert.equal(await railNow(page), 'places | metadata outline links | search transforms | export versions look settings');
    await configUntil(page, (text) => !/^rail/m.test(text));
  });
});

test('s switches Notes on: it takes its place in the rail with Alt+9, written in proposals', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await openKits(page);
    await page.keyboard.press('End');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-kits').getAttribute('aria-activedescendant')), 'marxy-kit-notes');
    await page.keyboard.press('s');
    await page.waitForFunction(() => document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="notes"]') !== null);
    assert.equal(await railNow(page), 'places | metadata outline links | search transforms | export versions | notes look settings');
    assert.match(await configText(page), /^proposals = \{ notes = true \}$/m);
    await page.waitForFunction(() => document.querySelector('.marxy-kits-row[data-marxy-kit="notes"] .marxy-kits-key')?.textContent === 'Alt+9');
  });
});

test('Enter opens a row, Escape folds it, and Escape again gives the drawer back', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await openKits(page);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.marxy-kits-open');
    assert.match(await page.locator('.marxy-kits-open').textContent(), /A button in the rail, Alt\+1\./);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('.marxy-kits-open') === null);
    assert.ok(await page.evaluate(() => document.activeElement?.classList.contains('marxy-kits')), 'the list keeps the keys');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__marxyHandle.frame().left.extra() === null);
  });
});

test('Settings\' Rail row says how the rail stands and opens Kits; it has no field', async () => {
  await withFrame({ files: FILES, open: [NOTES], config: 'rail = ["metadata", "places", "-", "outline", "links", "search", "transforms", "export", "versions"]\n' }, async (page, { mod }) => {
    await page.keyboard.press(`${mod}+Comma`);
    const row = page.locator('[data-marxy-setting="rail"]');
    await row.waitFor();
    assert.equal(await row.locator('input').count(), 0, 'no text field');
    assert.equal(await row.locator('.marxy-settings-table-summary').textContent(), '2 buttons moved');
    await row.getByText('Arrange in Kits').click();
    await page.waitForSelector('.marxy-kits:focus');
    assert.match(await listNow(page), /^\[On the rail\] metadata places \| outline/);
  });
});

test('Proposals lists ways of working only; a search for a kit\'s proposal finds the way to Kits', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page, { mod }) => {
    await page.keyboard.press(`${mod}+Comma`);
    await page.waitForSelector('[data-marxy-setting="proposals.glance"]');
    assert.equal(await page.locator('[data-marxy-setting="proposals.notes"]').count(), 0);
    assert.match(await page.locator('.marxy-settings-kits-note').textContent(), /Kits are switched in Kits/);
    await page.getByLabel('Find a setting').fill('notes');
    const notes = page.locator('[data-marxy-setting="proposals.notes"]');
    await notes.waitFor();
    assert.equal(await notes.locator('input').count(), 0, 'no switch here');
    await notes.getByText('Open Kits').click();
    await page.waitForSelector('.marxy-kits:focus');
  });
});
