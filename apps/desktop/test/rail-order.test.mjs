// The rail's order from config.toml's `rail`: the default rail is the app's own; another order moves the buttons, the
// rules between groups and the Alt+n chords; a panel left out has no button and no Alt+n and still opens by its kept
// chord and from the Line's commands; and a write of `rail` draws the rail again at once.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { drawerShows, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const FILES = { '/r/notes.md': '# Notes\n\nThe notes file.\n\n## Scope\n\nWhat is in scope.\n' };
const NOTES = '/r/notes.md';

/** The rail top to bottom: button ids, with `|` for each rule between groups. */
const railNow = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.marxy-rail > .marxy-l-rb, .marxy-rail > .marxy-l-rule')].map((e) => (e.classList.contains('marxy-l-rule') ? '|' : e.dataset.marxyLeft)).join(' '),
  );
/** The chord a button's tip shows, once the pointer rests on it. */
async function tipChord(page, id) {
  await page.mouse.move(900, 800);
  await page.hover(`.marxy-rail .marxy-l-rb[data-marxy-left="${id}"]`);
  await page.waitForFunction((id) => {
    const tip = document.querySelector('.marxy-l-tip');
    return !tip.hidden && tip.querySelector('b')?.textContent === document.querySelector(`.marxy-rail .marxy-l-rb[data-marxy-left="${id}"]`)?.getAttribute('aria-label');
  }, id);
  return page.evaluate(() => document.querySelector('.marxy-l-tip small').textContent);
}
const commandKey = (page, id) =>
  page.evaluate(async (id) => {
    const { commands } = await import('/src/commands/index.ts');
    const c = commands().find((x) => x.id === id);
    return c ? { key: c.key ?? null, keys: c.keys ?? [] } : null;
  }, id);

test('with no rail in config.toml the rail is the app\'s own, Alt+1 to Alt+8 in its order', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    assert.equal(await railNow(page), 'places | metadata outline links | search transforms | export versions look settings');
    assert.equal(await tipChord(page, 'outline'), 'Alt+3');
    assert.deepEqual(await commandKey(page, 'left.versions'), { key: 'Alt+8', keys: ['Mod+Alt+V'] });
  });
});

test('another order moves the buttons, the rules and the Alt+n chords; a panel left out keeps its kept chord and its command', async () => {
  const config = 'rail = ["search", "outline", "-", "places", "versions-not-a-panel"]\n';
  await withFrame({ files: FILES, open: [NOTES], config }, async (page) => {
    assert.equal(await railNow(page), 'search outline | places look settings', 'the named buttons, a rule, then the foot');
    assert.equal(await tipChord(page, 'search'), 'Alt+1');
    assert.equal(await tipChord(page, 'places'), 'Alt+3');
    await page.keyboard.press('Alt+Digit2');
    await drawerShows(page, 'outline');
    await page.keyboard.press('Alt+Digit3');
    await drawerShows(page, 'places');
    // Alt and its number again on the panel shown shuts the drawer to the rail.
    await page.keyboard.press('Alt+Digit3');
    await page.waitForFunction(() => document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="places"]')?.getAttribute('aria-pressed') === 'false');
    // No fourth button: Alt+4 shows nothing.
    await page.keyboard.press('Alt+Digit4');
    assert.equal(await page.evaluate(() => window.__marxyHandle.frame().left.shown()), null);
    // Versions has no button and no Alt+n, and opens by the chord it kept.
    assert.equal(await page.locator('.marxy-rail .marxy-l-rb[data-marxy-left="versions"]').count(), 0);
    assert.deepEqual(await commandKey(page, 'left.versions'), { key: null, keys: ['Mod+Alt+V'] });
    const mod = (await page.evaluate(() => navigator.platform)) === 'MacIntel' ? 'Meta' : 'Control';
    await page.keyboard.press(`${mod}+Alt+KeyV`);
    await drawerShows(page, 'versions');
  });
});

test('Links, left out, still opens from the Line\'s commands', async () => {
  await withFrame({ files: FILES, open: [NOTES], config: 'rail = ["places"]\n' }, async (page, { mod }) => {
    assert.equal(await railNow(page), 'places look settings');
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await page.keyboard.press(`${mod}+KeyK`);
    await page.waitForSelector('#marxy-palette[open]');
    await page.keyboard.type('>Links: show');
    await page.waitForFunction(() => /Links: show the panel/.test(document.querySelector('#marxy-palette .marxy-palette-row .marxy-palette-title')?.textContent ?? ''));
    await page.keyboard.press('Enter');
    await drawerShows(page, 'links');
  });
});

test('a write of rail draws the rail again at once, and the chords follow', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.evaluate(async () => {
      const { writeAndApply } = await import('/src/theme/live-config.ts');
      await writeAndApply(window.__marxyHandle, 'rail', '["links", "-", "export"]');
    });
    await page.waitForFunction(() => document.querySelectorAll('.marxy-rail > .marxy-l-rb').length === 4);
    assert.equal(await railNow(page), 'links | export look settings');
    assert.equal(await tipChord(page, 'export'), 'Alt+2');
    await page.keyboard.press('Alt+Digit2');
    await drawerShows(page, 'export');
    // Taken out again: the app's own rail.
    await page.evaluate(async () => {
      const { resetReaderKey } = await import('/src/theme/reader-config.ts');
      await resetReaderKey(window.__marxyHandle.shell, 'rail');
      const { readConfigNow } = await import('/src/theme/live-config.ts');
      const { applyAppConfig } = await import('/src/theme/app-config.ts');
      applyAppConfig(document.documentElement, await readConfigNow(window.__marxyHandle));
    });
    await page.waitForFunction(() => document.querySelectorAll('.marxy-rail > .marxy-l-rb').length === 10);
    assert.equal(await railNow(page), 'places | metadata outline links | search transforms | export versions look settings');
  });
});
