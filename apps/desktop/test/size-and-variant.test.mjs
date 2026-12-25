// The text size and light or dark, as the reader changes them (keys, the Line's commands, Settings), whichever paints the
// page: the look in look.toml or the theme config.toml names. A change is seen on the page in front, or it is not offered
// there and says where the thing is set; and config.toml is written only what the page shows.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
import { idle } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const PAGE = '/r/plans/plan.md';
const FILES = { [PAGE]: '# Plan\n\nThe first paragraph of the plan, long enough to wrap at least once in a column of the measure the look sets.\n\nA second.\n' };
const LOOK = (id, mode, rules = '') => `on = true\nlook = "${id}"\nmode = "${mode}"\nlean = false\n${rules}`;

/** What the reader sees of the page in front: its body text's size, whether its ground is light, and the look on it. */
const seen = (page) =>
  page.evaluate(() => {
    const host = document.querySelector('section.marxy-pane[data-marxy-focus]') ?? document.querySelector('section.marxy-pane');
    const p = host.querySelector('.marxy-article p');
    // The ground is the pane's own under a look, and shows through it from the window under a theme.
    let ground = host;
    while (ground.parentElement && /^(transparent|rgba\(.*, 0\))$/.test(getComputedStyle(ground).backgroundColor)) ground = ground.parentElement;
    const [r, g, b] = getComputedStyle(ground).backgroundColor.match(/[\d.]+/g).map(Number);
    return { size: p ? parseFloat(getComputedStyle(p).fontSize) : null, light: r + g + b > 384, look: host.getAttribute('data-marxy-look') };
  });
/** Waits until the page in front is as `want` says, each of its fields. */
async function becomes(page, want, why) {
  const deadline = Date.now() + 15_000;
  let now;
  do {
    now = await seen(page);
    if (Object.entries(want).every(([k, v]) => now[k] === v)) return now;
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
  } while (Date.now() < deadline);
  assert.fail(`${why}: ${JSON.stringify(now)}, not ${JSON.stringify(want)}`);
}
const writes = (page, path) => page.evaluate((path) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'writeFileAtomic' && c.args[0] === path).length, path);
const config = (page) => page.evaluate(async () => new TextDecoder().decode(await window.__marxyHandle.shell.readFile('/config')));
const flush = (page) => page.evaluate(async () => (await import('/src/look/store.ts')).flushLooks());
const looks = (page) => page.evaluate(async () => (await import('/src/look/store.ts')).lookState());
const offered = (page, id) => page.evaluate(async (id) => (await import('/src/frame/branches/run.ts')).canRun(window.__marxyHandle, id), id);
const command = (page, id) => page.evaluate(async (id) => (await import('/src/frame/branches/run.ts')).runCommand(window.__marxyHandle, id), id);
const toPage = (page) => page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
const notices = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent));
const says = (page, words) => page.waitForFunction((w) => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent.includes(w)), words);

test('with a look on the page Mod+= and Mod+- change its size and Mod+0 gives the look its own back; config.toml is not written', async () => {
  await withFrame({ files: { ...FILES, '/look.toml': LOOK('paper', 'day') }, open: [PAGE] }, async (page, { mod }) => {
    const start = await becomes(page, { look: 'paper' }, 'the look paints');
    await toPage(page);
    assert.equal(await offered(page, 'view.text-default'), false, 'the size is the look\'s own already');
    await page.keyboard.press(`${mod}+=`);
    await page.keyboard.press(`${mod}+=`);
    await page.waitForFunction((s) => parseFloat(getComputedStyle(document.querySelector('.marxy-article p')).fontSize) > s + 1.5, start.size);
    await page.keyboard.press(`${mod}+-`);
    await page.keyboard.press(`${mod}+0`);
    await becomes(page, { size: start.size }, 'Mod+0');
    await flush(page);
    assert.deepEqual((await looks(page)).tweaks, {});
    assert.equal(await writes(page, '/config'), 0, 'nothing of it goes to config.toml');
  });
});

test('with a look on, the commands for light and dark turn the page, and a theme chosen is the theme on the page', async () => {
  await withFrame({ files: { ...FILES, '/look.toml': LOOK('paper', 'day') }, open: [PAGE] }, async (page) => {
    await becomes(page, { look: 'paper', light: true }, 'the look paints');
    assert.equal(await offered(page, 'view.variant-light'), false);
    await command(page, 'view.variant-dark');
    await becomes(page, { look: 'paper', light: false }, 'Use dark variant');
    assert.equal(await writes(page, '/config'), 0);
    // Ink is the theme under the look: offered, and the page is given to it.
    await command(page, 'view.theme-ink');
    await becomes(page, { look: null, light: false }, 'Theme: Ink');
    assert.equal(await writes(page, '/config'), 0, 'config.toml means Ink already');
    assert.equal(await offered(page, 'view.theme-ink'), false);
  });
});

test('variant = "auto" goes on following the system after the text size is changed, by either key', async () => {
  await withFrame({ files: FILES, open: [PAGE], config: 'variant = "auto"\n', media: { colorScheme: 'dark' } }, async (page, { mod }) => {
    await becomes(page, { light: false, size: 20 }, 'the system is dark');
    await toPage(page);
    await page.keyboard.press(`${mod}+=`);
    await becomes(page, { size: 21 }, 'Mod+=');
    await page.emulateMedia({ colorScheme: 'light' });
    await becomes(page, { light: true, size: 21 }, 'the system turned light');
    await page.keyboard.press('-');
    await becomes(page, { size: 20 }, '-');
    await page.emulateMedia({ colorScheme: 'dark' });
    await becomes(page, { light: false }, 'the system turned dark');
    await page.waitForFunction(async () => /size = 20/.test(new TextDecoder().decode(await window.__marxyHandle.shell.readFile('/config'))));
    assert.match(await config(page), /^variant = "auto"$/m);
  });
});

test('a page whose size a rule sets says so when a key asks for another, and nothing is changed', async () => {
  const rule = '[[rule]]\nid = "plans"\nlabel = "Files in plans/ at 24 px"\non = true\n[rule.when]\npath = "plans/"\n[rule.set]\nsize = 24\n';
  await withFrame({ files: { ...FILES, '/look.toml': LOOK('paper', 'day', rule) }, open: [PAGE] }, async (page, { mod }) => {
    const start = await becomes(page, { look: 'paper' }, 'the look paints');
    await toPage(page);
    await page.keyboard.press(`${mod}+=`);
    await says(page, 'A rule sets the text size here: “Files in plans/ at 24 px”');
    assert.deepEqual((await looks(page)).tweaks, {});
    assert.equal((await seen(page)).size, start.size);
  });
});

test('Fjord is drawn dark only: as a look and as the theme, N says so and writes nothing, and the light variant is not offered', async () => {
  const N = 'Fjord is drawn dark only, so the page stays dark';
  await withFrame({ files: { ...FILES, '/look.toml': LOOK('fjord', 'night') }, open: [PAGE] }, async (page) => {
    await becomes(page, { look: 'fjord', light: false }, 'the look paints');
    await toPage(page);
    assert.equal(await offered(page, 'view.variant-light'), false);
    await page.keyboard.press('Shift+N');
    await says(page, N);
    assert.equal((await looks(page)).mode, 'night');
  });
  await withFrame({ files: FILES, open: [PAGE], config: 'theme = "fjord"\n' }, async (page) => {
    await idle(page);
    await toPage(page);
    assert.equal(await offered(page, 'view.variant-light'), false);
    await page.keyboard.press('Shift+N');
    await says(page, N);
    assert.equal(await config(page), 'theme = "fjord"\n');
  });
});

test('a picture in front has no text to size: Mod+= is not offered and writes nothing', async () => {
  const PNG = readFileSync(new URL('../../../fixtures/demo/images/tidemark-icon.png', import.meta.url));
  await withFrame({ files: { '/r/icon.png': PNG }, open: ['/r/icon.png'] }, async (page, { mod }) => {
    await idle(page);
    assert.equal(await offered(page, 'view.text-larger'), false);
    await page.keyboard.press(`${mod}+=`);
    await idle(page);
    assert.equal(await writes(page, '/config'), 0);
  });
});

test('Settings under a look: the rows it sets say what it has and whose it is, with no control; Use the theme gives them back, and they work', async () => {
  const row = (key) => `[data-marxy-setting="${key}"]`;
  const KEYS = ['theme', 'variant', 'size', 'measure'];
  await withFrame({ files: { ...FILES, '/look.toml': LOOK('paper', 'day') }, open: [PAGE], config: 'size = 24\n' }, async (page, { mod }) => {
    await becomes(page, { look: 'paper' }, 'the look paints');
    await page.keyboard.press(`${mod}+Comma`);
    await page.waitForSelector(row('measure'));
    for (const key of KEYS) {
      assert.equal(await page.locator(`${row(key)} :is(input, select, .marxy-setting-dot)`).count(), 0, `${key} has nothing to set`);
      assert.match(await page.locator(`${row(key)} .marxy-setting-why`).textContent(), /^The look Paper paints the page and sets this\./, key);
      assert.equal(await page.locator(`${row(key)} button`, { hasText: 'Open Look' }).count(), 1);
    }
    assert.match(await page.locator(`${row('size')} .marxy-setting-why`).textContent(), /config\.toml’s 24 px is for when a theme does/);
    assert.equal(await page.locator(`${row('variant')} .marxy-settings-table-summary`).textContent(), 'Light');
    // The row follows the look: Mod+= from here makes the page larger, and the row says the new size.
    const was = parseFloat(await page.locator(`${row('size')} .marxy-settings-table-summary`).textContent());
    await page.keyboard.press(`${mod}+=`);
    await page.waitForFunction(([sel, n]) => document.querySelector(sel).textContent === `${n} px`, [`${row('size')} .marxy-settings-table-summary`, was + 1]);
    assert.equal(await config(page), 'size = 24\n');

    await page.locator(`${row('theme')} button`, { hasText: 'Use the theme' }).click();
    await becomes(page, { look: null, size: 24 }, 'the theme paints, at config.toml\'s size');
    for (const key of KEYS) assert.ok((await page.locator(`${row(key)} :is(input, select)`).count()) > 0, `${key} can be set`);
    await page.locator(`${row('size')} input[type="range"]`).fill('32');
    await becomes(page, { size: 32 }, 'Text size');
    // Each write draws the rows again: the click waits for the one before, and is judged by the page, not by the control it was on.
    await page.waitForFunction(async () => new TextDecoder().decode(await window.__marxyHandle.shell.readFile('/config')).includes('size = 32'));
    await page.locator(`${row('variant')} input[value="light"]`).click({ force: true });
    await becomes(page, { light: true }, 'Variant');
    // A theme drawn for the dark only takes Variant's control with it.
    await page.locator(`${row('theme')} select`).selectOption('fjord');
    await page.waitForFunction((sel) => document.querySelector(sel).disabled, `${row('variant')} input[value="light"]`);
    assert.match(await page.locator(`${row('variant')} .marxy-setting-why`).textContent(), /^Fjord is drawn dark only/);
    assert.equal(await page.locator(`${row('variant')} .marxy-setting-dot`).count(), 0);
  });
});

test('a value config.toml cannot use is said once at launch, with the one in force, and Settings names it on the row', async () => {
  const bad = 'theme = 5\nsize = 12\nmeasure = 20\n';
  await withFrame({ files: FILES, open: [PAGE], config: bad }, async (page, { mod }) => {
    const want = ['measure 20 is outside 45–80 characters; using 45', 'size 12 is outside 15–50 px; using 15', 'theme was invalid; using ink'];
    await page.waitForFunction((n) => document.querySelectorAll('.marxy-notice-text').length >= n, want.length);
    assert.deepEqual((await notices(page)).sort(), want);
    await page.keyboard.press(`${mod}+Comma`);
    await page.waitForSelector('[data-marxy-setting="measure"]');
    assert.match(await page.locator('[data-marxy-setting="size"] .marxy-setting-meta').textContent(), /so 15 px is in force/);
    assert.match(await page.locator('[data-marxy-setting="theme"] .marxy-setting-meta').textContent(), /so the default is in force/);
    assert.equal(await config(page), bad, 'the file is the reader\'s to mend');
  });
});
