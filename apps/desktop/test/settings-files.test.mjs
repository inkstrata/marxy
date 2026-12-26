// config.toml, look.toml and a look of the reader's own, edited in another program while Marxy runs, as the reader sees it:
// the page takes what the file says, the text-size keys start from it, a file half saved changes nothing, and neither
// Settings nor Look writes over the edit. And Settings under the hand: a press while its rows are drawn again, a slider put
// back, and where the focus is after a question is answered.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
import { idle } from './support/kit.mjs';
import { dialTo, openLook } from './support/look-kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const PAGE = '/r/plans/plan.md';
const FILES = { [PAGE]: '# Plan\n\nThe first paragraph of the plan, long enough to wrap at least once in a column of the measure the look sets.\n\nA second.\n' };
const app = (files, config, fn, viewport) => withFrame({ files: { ...FILES, ...files }, open: [PAGE], config, viewport }, async (page, kit) => {
  // The settings folder is watched once the first document is up.
  await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'watch' && c.args[0] === '/looks'));
  await fn(page, kit);
});

/** `path` holds `text` now (null: it is gone), by another program, and the watch says so. */
const elsewhere = (page, path, text) => page.evaluate(({ path, text }) => {
  const { shell } = window.__marxyHandle;
  if (text === null) shell.remove(path);
  else shell.plant(path, new TextEncoder().encode(text));
  shell.emit([{ kind: text === null ? 'removed' : 'modified', path }]);
}, { path, text });
const read = (page, path) => page.evaluate(async (path) => new TextDecoder().decode(await window.__marxyHandle.shell.readFile(path)), path);
/** Waits, on frames, until the body text is `px` high. */
const sizeIs = (page, px) => page.waitForFunction((px) => parseFloat(getComputedStyle(document.querySelector('[data-marxy-pane="0"] .marxy-article p')).fontSize) === px, px);
const sizeNow = (page) => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-marxy-pane="0"] .marxy-article p')).fontSize));
/** Waits until the file at `path` holds what `re` finds. */
const fileSays = (page, path, re) => page.evaluate(async ({ path, source }) => {
  const re = new RegExp(source);
  while (!re.test(new TextDecoder().decode(await window.__marxyHandle.shell.readFile(path).catch(() => new Uint8Array())))) await new Promise((r) => requestAnimationFrame(r));
}, { path, source: re.source });
/** Waits, on frames, until `src`, a function of the look store and the theme's modules, says yes. */
const until = (page, src) => page.evaluate(async (src) => {
  const app = { ...(await import('/src/look/store.ts')), ...(await import('/src/theme/user-theme.ts')) };
  const holds = new Function('app', `return ${src}`);
  while (!holds(app)) await new Promise((r) => requestAnimationFrame(r));
}, src);
const notices = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent));
const says = (page, words) => page.waitForFunction((w) => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent.includes(w)), words);
const toPage = (page) => page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
const settings = async (page) => {
  await page.evaluate(() => window.__marxyHandle.frame().left.openExtra('settings'));
  await page.waitForSelector('[data-marxy-settings] [data-marxy-setting]');
  await idle(page);
};
const row = (key) => `[data-marxy-setting="${key}"]`;
const shut = async (page) => {
  await page.keyboard.press('ControlOrMeta+Comma');
  await page.waitForFunction(() => document.querySelector('[data-marxy-settings]') === null);
};

test('with Settings closed a size written in config.toml by hand is on the page at once, and Mod+= goes on from it', async () => {
  await app({}, '# mine\nsize = 22\n', async (page, { mod }) => {
    await sizeIs(page, 22);
    await elsewhere(page, '/config', '# mine\nsize = 28\ncolumn = "left"\n');
    await sizeIs(page, 28);
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-column') === 'left');
    await toPage(page);
    await page.keyboard.press(`${mod}+Equal`);
    await sizeIs(page, 29);
    await fileSays(page, '/config', /size = 29/);
    assert.equal(await read(page, '/config'), '# mine\nsize = 29\ncolumn = "left"\n');
    // An edit no watch has told of: the key reads the file before it counts from it.
    await page.evaluate(() => window.__marxyHandle.shell.plant('/config', new TextEncoder().encode('size = 34\n')));
    await page.keyboard.press(`${mod}+Minus`);
    await fileSays(page, '/config', /size = 33/);
    await sizeIs(page, 33);
    assert.deepEqual(await notices(page), [], 'nothing to say of an edit the reader made');
  });
});

test('a theme named in config.toml by hand is on the page at once', async () => {
  await app({}, 'theme = "warm"\n', async (page) => {
    await elsewhere(page, '/config', 'theme = "polar"\n');
    await until(page, "app.currentThemeName() === 'polar'");
  });
});

test('a config.toml half saved leaves the settings as they were, and Marxy says so once when it stays broken; mended, it is read', async () => {
  await app({}, 'size = 26\n', async (page) => {
    await sizeIs(page, 26);
    await page.evaluate(() => {
      window.__sizes = new Set();
      const p = document.querySelector('[data-marxy-pane="0"] .marxy-article p');
      const note = () => { window.__sizes.add(getComputedStyle(p.isConnected ? p : document.querySelector('[data-marxy-pane="0"] .marxy-article p')).fontSize); requestAnimationFrame(note); };
      note();
    });
    await elsewhere(page, '/config', '');
    await elsewhere(page, '/config', 'size = 2');
    await elsewhere(page, '/config', 'size = [\n');
    await says(page, 'config.toml cannot be read');
    assert.deepEqual(await page.evaluate(() => [...window.__sizes]), ['26px'], 'no other size was ever on the page');
    await settings(page);
    assert.equal(await page.locator(`${row('size')} input[type="range"]`).inputValue(), '26', 'Settings shows what is in force');
    assert.match(await page.locator('.marxy-settings-warning').textContent(), /not valid TOML.*settings in force stand/);
    await elsewhere(page, '/config', 'size = 24\n');
    await sizeIs(page, 24);
    await page.waitForFunction(() => document.querySelector('.marxy-settings-warning') === null);
  });
});

test('a look.toml and a look of the reader\'s own edited by hand are on the page at once, and a dial moved after keeps the edit', async () => {
  const own = (size) => `name = "Mine"\n\n[type]\nsize = ${size}\n`;
  await app({ '/look.toml': 'on = true\nlook = "paper"\nmode = "day"\n', '/looks/mine.look.toml': own(21) }, undefined, async (page) => {
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-look') === 'paper');
    await elsewhere(page, '/look.toml', '# by hand\non = true\nlook = "mine"\nmode = "day"\n');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-look') === 'mine');
    // A size is made as large to the eye as the face at hand needs: half a pixel more in this one.
    await sizeIs(page, 21.5);
    await elsewhere(page, '/looks/mine.look.toml', own(27));
    await sizeIs(page, 27.5);
    assert.equal(await read(page, '/look.toml'), '# by hand\non = true\nlook = "mine"\nmode = "day"\n', 'taken, and not written over');
    // Half saved: the look stands.
    await elsewhere(page, '/look.toml', 'on = ');
    await says(page, 'look.toml could not be read');
    assert.equal(await sizeNow(page), 27.5);
    await elsewhere(page, '/look.toml', 'on = true\nlook = "mine"\nmode = "day"\n[tweaks.mine.type]\nleading = 1.9\n');
    await until(page, "app.lookState().tweaks.mine?.lead === 1.9");
    await openLook(page, 'type');
    await dialTo(page, 'Size', 30);
    await fileSays(page, '/look.toml', /size = 30/);
    assert.match(await read(page, '/look.toml'), /leading = 1\.9/);
    assert.deepEqual((await notices(page)).filter((t) => /restart|was changed outside/.test(t)), []);
    // Made by hand while Look is open: Revert goes back to the file's word on it, not to before it.
    await elsewhere(page, '/look.toml', (await read(page, '/look.toml')).replace('leading = 1.9', 'leading = 1.7'));
    await until(page, "app.lookState().tweaks.mine?.lead === 1.7");
    await page.getByRole('button', { name: 'Revert' }).first().click();
    await until(page, 'app.lookState().tweaks.mine?.size === undefined');
    assert.equal(await page.evaluate(async () => (await import('/src/look/store.ts')).lookState().tweaks.mine?.lead), 1.7);
  }, { width: 1900, height: 900 });
});

test('Settings closed with something half typed leaves an edit of the same key made in the file, and says what it did not write', async () => {
  await app({}, 'external_editor = "code"\n', async (page) => {
    await settings(page);
    const field = page.locator(`${row('external_editor')} input[type="text"]`);
    await field.focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' --wa');
    await elsewhere(page, '/config', 'external_editor = "vim"\nshow_whitespace = true\n');
    await page.waitForFunction(() => document.querySelector('[data-marxy-setting="show_whitespace"] input')?.checked === true);
    assert.equal(await field.inputValue(), 'code --wa');
    await shut(page);
    await says(page, 'code --wa');
    await idle(page);
    assert.equal(await read(page, '/config'), 'external_editor = "vim"\nshow_whitespace = true\n');
    // With nothing changed under the hand, what was typed is given to the file as the field is left.
    await settings(page);
    await field.focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' -x');
    await elsewhere(page, '/config', 'external_editor = "vim"\n');
    await page.waitForFunction(() => document.querySelector('[data-marxy-setting="show_whitespace"] input')?.checked === false);
    await shut(page);
    await fileSays(page, '/config', /vim -x/);
    // Edited a moment before Settings closes, and no watch has told of it yet: the same.
    await settings(page);
    await field.focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' -y');
    await page.evaluate(() => window.__marxyHandle.shell.plant('/config', new TextEncoder().encode('external_editor = "nano"\n')));
    await shut(page);
    await says(page, 'vim -x -y');
    await idle(page);
    assert.equal(await read(page, '/config'), 'external_editor = "nano"\n');
    // And with the file caught half saved.
    await settings(page);
    await field.focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' -z');
    await page.evaluate(() => window.__marxyHandle.shell.plant('/config', new TextEncoder().encode('external_editor = "na')));
    await shut(page);
    await says(page, 'nano -z');
    await idle(page);
    assert.equal(await read(page, '/config'), 'external_editor = "na');
    assert.deepEqual((await notices(page)).filter((t) => /change it again/.test(t)), []);
  });
});

test('a control pressed as the rows are drawn again is still pressed: a field left by a click on a switch, and a file changed between the two halves of a click', async () => {
  await app({}, 'external_editor = "code"\n', async (page) => {
    await settings(page);
    const press = async (key) => {
      const box = page.locator(`${row(key)} input[role="switch"]`);
      await box.scrollIntoViewIfNeeded();
      const b = await box.boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      return b.y;
    };
    const top = async (key) => (await page.locator(`${row(key)} input[role="switch"]`).boundingBox()).y;
    await page.locator(`${row('external_editor')} input[type="text"]`).focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' -n');
    const at = await press('show_whitespace');
    // The press took the focus from the field, which gave what was typed to the file: the rows are due to be drawn again.
    await fileSays(page, '/config', /code -n/);
    await idle(page);
    assert.equal(await top('show_whitespace'), at, 'the file card at the foot of the drawer marks the line without taking the drawer to it');
    await page.mouse.up();
    await fileSays(page, '/config', /show_whitespace = true/);
    await page.waitForFunction(() => document.querySelector('[data-marxy-setting="show_whitespace"] [data-marxy-dot]') !== null);
    await press('show_whitespace');
    await elsewhere(page, '/config', 'show_whitespace = true\nsize = 25\n');
    await sizeIs(page, 25);
    await page.mouse.up();
    await fileSays(page, '/config', /show_whitespace = false|^size = 25\n$/);
    await page.waitForFunction(() => document.querySelector('[data-marxy-setting="size"] output')?.textContent === '25 px', null, { timeout: 10_000 });
  });
});

test('a slider dragged and put back says at once what it said, and what the file says since is shown as it is let go', async () => {
  await app({}, '', async (page) => {
    await settings(page);
    const slider = page.locator(`${row('chrome_size')} input[type="range"]`);
    const words = () => page.locator(`${row('chrome_size')} output`).textContent();
    await slider.scrollIntoViewIfNeeded();
    const before = await words();
    const b = await slider.boundingBox();
    const at = await slider.evaluate((s) => (Number(s.value) - Number(s.min)) / (Number(s.max) - Number(s.min)));
    // The thumb's centre runs from half its width in to half its width short of the end.
    const x = b.x + 8 + (b.width - 16) * at;
    const y = b.y + b.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width - 9, y, { steps: 4 });
    assert.notEqual(await words(), before);
    // Back to the stop it began on, which each engine's thumb has a pixel or two elsewhere.
    const began = await slider.evaluate((s) => s.defaultValue);
    for (let dx = 24; dx >= -24 && (await slider.inputValue()) !== began; dx -= 2) await page.mouse.move(x + dx, y);
    assert.equal(await slider.inputValue(), began);
    assert.equal(await words(), before, 'back where it began, it says what it said');
    await elsewhere(page, '/config', 'chrome_size = 18\n');
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--marxy-size-chrome') === '18px');
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelector('[data-marxy-setting="chrome_size"] output')?.textContent === '18 px', null, { timeout: 10_000 });
    assert.equal(await read(page, '/config'), 'chrome_size = 18\n');
  });
});

test('after Clear all versions the focus is on its row, not lost to the page', async () => {
  const sha = 'a'.repeat(64);
  await app({ [`/data/versions-${sha}.json`]: '{"version":1}', [`/data/versions-${sha}-01`]: 'hello' }, undefined, async (page) => {
    await settings(page);
    await page.waitForSelector('[data-marxy-clear="ask"]:enabled');
    await page.locator('[data-marxy-clear="ask"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.activeElement.dataset.marxyClear === 'cancel');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.marxyClear), 'confirm');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-marxy-clear="confirm"]') === null);
    await idle(page);
    assert.equal(await page.evaluate(() => document.activeElement.closest('[data-marxy-stored]')?.dataset.marxyStored ?? document.activeElement.tagName), 'versions');
  });
});

test('the first dial moved in Look leaves the text at config.toml\'s size, and the size dial says it', async () => {
  await app({}, 'size = 26\nmeasure = 58\n', async (page) => {
    await sizeIs(page, 26);
    await openLook(page, 'type');
    assert.equal(await page.locator('.marxy-lk-section-body:not([hidden]) input[aria-label="Size"]').inputValue(), '26');
    await dialTo(page, 'Leading', 1.8);
    await until(page, "app.looksOn()");
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').hasAttribute('data-marxy-look'));
    await idle(page);
    assert.equal(await sizeNow(page), 26);
    await fileSays(page, '/look.toml', /size = 26/);
    assert.match(await read(page, '/look.toml'), /measure = 58/);
  }, { width: 1900, height: 900 });
});
