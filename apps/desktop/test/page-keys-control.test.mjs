// Control with a letter over a page (palette/commands.ts `chordMatches`): on a Mac, Control is a modifier of its own, so
// Control+D is not the page's `d`; off a Mac, Ctrl is Mod and its chords are unchanged. Playwright WebKit over the memory
// shell, with the platform set either way so the file means the same on every runner.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';
import { openBrowser } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

/** A browser whose pages report `platform`, set before the app's scripts run. */
const on = (platform) => async () => {
  const browser = await openBrowser();
  const newPage = browser.newPage.bind(browser);
  browser.newPage = async (options) => {
    const page = await newPage(options);
    await page.addInitScript((p) => Object.defineProperty(Navigator.prototype, 'platform', { configurable: true, get: () => p }), platform);
    return page;
  };
  return browser;
};

const files = { '/docs/p.md': Array.from({ length: 12 }, (_, i) => `Para ${i + 1}.`).join('\n\n') + '\n' };
const settle = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100)))));
/** What a key could change: the parts, the cursor, what holds focus, and whether a pop-up, menu or note opened. */
const state = (p) =>
  p.evaluate(() => ({
    parts: [...document.querySelectorAll('.marxy-article p')].map((e) => e.textContent).join('|'),
    cursor: [...document.querySelectorAll('.marxy-article p')].findIndex((e) => e.classList.contains('marxy-cursor')),
    focus: document.activeElement?.className ?? '',
    opened: document.querySelectorAll('.marxy-look-pop, .marxy-verb-menu, .marxy-mnote-field, .cm-editor').length,
  }));
const ready = async (p) => {
  await p.waitForFunction(() => document.querySelector('.marxy-article p'));
  await p.evaluate(() => document.activeElement?.blur?.());
  await p.keyboard.press('j');
  await p.keyboard.press('j');
  await p.waitForFunction(() => document.querySelector('.marxy-article p.marxy-cursor'));
  await settle(p);
};

test('on a Mac, Control with a page letter does nothing; the bare letter and Command chords still act', async () => {
  await withFrame({ files, open: ['/docs/p.md'], launch: on('MacIntel') }, async (p, { mod }) => {
    assert.equal(mod, 'Meta');
    await ready(p);
    const before = await state(p);
    // Not Control+A: off a Mac host the browser's own Select all answers it before the page sees it (the unit cases hold it).
    for (const k of ['d', 'j', 'e', 'n', 'r']) {
      await p.keyboard.press(`Control+${k}`);
      await settle(p);
      assert.deepEqual(await state(p), before, `Control+${k.toUpperCase()} changed nothing`);
    }
    await p.keyboard.press('j');
    await p.waitForFunction((from) => [...document.querySelectorAll('.marxy-article p')].findIndex((e) => e.classList.contains('marxy-cursor')) === from + 1, before.cursor);
    await p.keyboard.press('d');
    await p.waitForFunction(() => document.querySelectorAll('.marxy-article p').length === 11);
    await p.keyboard.press('u');
    await p.waitForFunction(() => document.querySelectorAll('.marxy-article p').length === 12);
    await p.keyboard.press('Meta+Shift+P');
    await p.waitForFunction(() => document.activeElement?.classList.contains('marxy-palette-query'));
    await p.keyboard.press('Escape');
  });
});

test('off a Mac, Ctrl is Mod: Ctrl+D is not the page key, and Ctrl+Shift+P opens the palette', async () => {
  await withFrame({ files, open: ['/docs/p.md'], launch: on('Win32') }, async (p, { mod }) => {
    assert.equal(mod, 'Control');
    await ready(p);
    const before = await state(p);
    await p.keyboard.press('Control+d');
    await settle(p);
    assert.equal((await state(p)).parts, before.parts, 'Ctrl+D removed nothing');
    await p.keyboard.press('Control+Shift+P');
    await p.waitForFunction(() => document.activeElement?.classList.contains('marxy-palette-query'));
    await p.keyboard.press('Escape');
  });
});
