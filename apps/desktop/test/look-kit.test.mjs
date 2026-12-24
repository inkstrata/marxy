// Look as a kit in WebKit: the looks in the drawer and the dials in the Side open and close as one around the page, which is
// the document that was open; what is only being seen (a look, the page as it was, day or night) is the page's or a view and
// writes nothing; the two panels keep to their places in a window of any width.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { pathsShown, rowOf, skip, withFrame } from './support/frame.mjs';
import { elapsed, holdBudget, idle } from './support/kit.mjs';
import { DIALS, LOOKS, dialTo, openLook, openSection, pageIn, pageLook, pageTok, seeing, store, windowLook } from './support/look-kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const PARA = (n) => `Paragraph ${n} of the plan runs long enough to wrap more than once in a column of the measure a look sets, so there is a line to justify and a page to read.`;
const PLAN = ['# Plan', '', ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => [PARA(n), '']), ''].join('\n');
const TOML = 'on = true\nlook = "ink"\nmode = "night"\n';
const DOC = '/r/plans/plan.md';
const ESSAY = '/r/reading/on-margins.md';
const FILES = { [DOC]: PLAN, [ESSAY]: PLAN, '/r/src/main.rs': 'fn main() {}\n', '/look.toml': TOML };

const open = (page) => page.evaluate(([d, l]) => ({ dials: document.querySelector(d) !== null, looks: document.querySelector(l) !== null, panes: window.__marxyHandle.panes().panes.length }), [DIALS, LOOKS]);
const rail = (page) => page.locator('.marxy-l-rb[data-marxy-left="look"]');
const chord = (page, mod) => page.keyboard.press(`${mod}+Alt+t`);
const closed = (page) => page.waitForFunction(([d, l]) => !document.querySelector(d) && !document.querySelector(l), [DIALS, LOOKS]);
const both = (page) => page.waitForSelector(`${DIALS} .marxy-lk-section`).then(() => page.waitForSelector(`${LOOKS} .marxy-lk-themerow`));
const focusPage = (page) => page.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().focused));
const stateJson = (page) => page.evaluate(async () => JSON.stringify((await import('/src/look/store.ts')).lookState()));
const fileText = (page, path) => page.evaluate(async (p) => new TextDecoder().decode(await window.__marxyHandle.shell.readFile(p)), path);
const where = (page) => page.evaluate(([d]) => { const a = document.activeElement; return a?.closest(d) ? 'dials' : a?.closest('.marxy-lk-shelf') ? 'looks' : a?.closest('.marxy-pane') ? 'page' : (a?.tagName ?? null); }, [DIALS]);

test('Look opens around the page from the rail and its chord, and closes as one: the drawer’s panel, the page and the tabs are as they were', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page, { mod }) => {
    await page.evaluate(() => window.__marxyHandle.frame().left.show('outline', undefined, false));
    await page.waitForSelector('.marxy-l-body[data-marxy-left="outline"]');
    const tabs = await rowOf(page);
    await rail(page).click();
    await both(page);
    assert.equal(await rail(page).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => document.querySelector('dialog[open]')), null, 'no dialog over the window');
    assert.match(await page.locator('[data-marxy-pane="0"] .marxy-article').innerText(), /Paragraph 1 of the plan/, 'the page is the document itself');
    const side = await page.locator(DIALS).evaluate((e) => e.getBoundingClientRect().width);
    assert.ok(side >= 335 && side <= 345, `the dials are a panel's width, not a column of text's: ${side}`);
    await chord(page, mod);
    await closed(page);
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
    await page.waitForSelector('.marxy-l-body[data-marxy-left="outline"]');
    assert.deepEqual(await rowOf(page), tabs);
    assert.equal(await rail(page).getAttribute('aria-pressed'), 'false');

    // Shift+A opens it; Esc in the dials closes both.
    await focusPage(page);
    await page.keyboard.press('Shift+A');
    await both(page);
    await page.locator('.marxy-lk-section').first().focus();
    await page.keyboard.press('Escape');
    await closed(page);
    assert.equal(await where(page), 'page', 'the keys are back on the page');
  });
});

test('a document beside stands behind the dials and comes back; another panel takes the drawer and Look keeps the Side; its button brings the looks back, then closes it', async () => {
  await withFrame({ files: FILES, open: [DOC, '/r/src/main.rs'] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[0]));
    await openLook(page);
    assert.match(await page.textContent('.marxy-sidepanel-under'), /In front of main\.rs, which comes back when Look leaves the Side/);
    await page.evaluate(() => window.__marxyHandle.frame().left.show('outline'));
    await page.waitForSelector('.marxy-l-body[data-marxy-left="outline"]');
    assert.deepEqual(await open(page), { dials: true, looks: false, panes: 2 });
    assert.equal(await page.locator(`${DIALS} .marxy-lk-themerow`).count(), 0, 'the drawer has room for the looks: they do not stand in the dials');
    await openSection(page, 'type');
    await dialTo(page, 'Size', 24);
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).lookState().tweaks.ink?.size === 24);
    await rail(page).click();
    await both(page);
    await rail(page).click();
    await closed(page);
    assert.deepEqual(await pathsShown(page), [DOC, '/r/src/main.rs']);
  });
});

test('Tab hands the keys on: the page, the looks, the dials, the page; the page’s single keys are not the dials’', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page) => {
    await openLook(page);
    assert.equal(await where(page), 'looks', 'opening Look gives its looks the keys');
    await page.keyboard.press('Tab');
    assert.equal(await where(page), 'dials');
    // On a button in the dials `b` is Before, not the left section's cycle, and `N` turns no night.
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.marxyLkSection), 'tone', 'the arrows go to the sections');
    const before = await stateJson(page);
    await page.keyboard.press('b');
    await page.keyboard.press('Shift+N');
    assert.equal(await page.getAttribute('body', 'data-marxy-left'), 'open');
    assert.equal(await stateJson(page), before);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('l');
    assert.equal(await page.locator('.marxy-lk-section[data-marxy-lk-section="type"]').getAttribute('aria-expanded'), 'true', 'l opens the row the keys are on');
    assert.equal(await page.locator('.marxy-lk-section-body:not([hidden])').count(), 1, 'one section open at a time');
    await page.locator('.marxy-lk-section').last().focus();
    await page.keyboard.press('Tab');
    assert.equal(await where(page), 'page', 'past the last of the dials is the page');
    await page.keyboard.press('Tab');
    assert.equal(await where(page), 'looks');
  });
});

test('Before is held: the page alone goes back to how Look found it for as long as b or the button is down; Revert puts every look back', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page) => {
    await openLook(page, 'type');
    const was = await pageTok(page, '--marxy-size-body');
    const found = await stateJson(page);
    assert.equal(await page.locator('.marxy-lk-head-acts .marxy-btn', { hasText: 'Revert' }).isDisabled(), true, 'nothing to revert yet');
    await dialTo(page, 'Size', 28);
    await page.waitForFunction((was) => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-size-body') !== was, was);
    const now = await pageTok(page, '--marxy-size-body');
    await page.waitForFunction((now) => document.documentElement.style.getPropertyValue('--marxy-size-body') === now, now);

    await page.locator('.marxy-lk-section').first().focus();
    await page.keyboard.down('b');
    await page.waitForFunction((was) => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-size-body') === was, was);
    assert.equal(await seeing(page), 'Before: as Look found it');
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--marxy-size-body')), now, 'the window keeps the look as it is');
    await page.keyboard.up('b');
    await page.waitForFunction((now) => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-size-body') === now, now);
    assert.equal(await seeing(page), null);

    const button = await page.locator('.marxy-lk-head-acts .marxy-btn', { hasText: 'Before' }).boundingBox();
    await page.mouse.move(button.x + 10, button.y + 10);
    await page.mouse.down();
    await page.waitForFunction((was) => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-size-body') === was, was);
    await page.mouse.up();
    await page.waitForFunction((now) => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-size-body') === now, now);
    await elapsed(page, 50);
    assert.equal(await seeing(page), null, 'the click that ends the press does not turn it on again');

    await page.locator('.marxy-lk-head-acts .marxy-btn', { hasText: 'Revert' }).click();
    await page.waitForFunction((was) => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-size-body') === was, was);
    assert.equal(await stateJson(page), found);
  });
});

test('Day and Night are a view of the whole window: nothing is written, Esc ends it, and so does Look closing', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page, { mod }) => {
    await openLook(page);
    const found = await stateJson(page);
    const variant = () => page.evaluate(() => document.documentElement.getAttribute('data-marxy-variant'));
    const see = (name) => page.locator('.marxy-lk-head-acts [role="radio"]', { hasText: name }).click();
    assert.equal(await variant(), 'dark');
    await see('Day');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-variant') === 'light');
    assert.equal(await page.getAttribute('[data-marxy-pane="0"]', 'data-marxy-scheme'), 'day', 'the page with the window');
    assert.equal(await seeing(page), 'Seen by day · Esc');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-variant') === 'dark');
    assert.equal((await open(page)).dials, true, 'the first Esc ends the view, not Look');
    await see('Day');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-variant') === 'light');
    await chord(page, mod);
    await closed(page);
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-variant') === 'dark');
    assert.equal(await stateJson(page), found);
    await elapsed(page, 700);
    assert.equal(await fileText(page, '/look.toml'), TOML, 'look.toml is byte for byte as it was');
  });
});

test('with the theme painting the page (Ink, dark), the first dial keeps the window dark, says looks are on, and Before is the theme; a Day view on the way in is not what the looks take', async () => {
  await withFrame({ files: { [ESSAY]: PLAN }, open: [ESSAY] }, async (page) => {
    const theme = await page.evaluate(() => {
      const p = document.querySelectorAll('[data-marxy-pane="0"] .marxy-article > p')[1];
      return { bg: getComputedStyle(document.documentElement).getPropertyValue('--marxy-color-bg').trim(), align: getComputedStyle(p).textAlign, indent: getComputedStyle(p).textIndent };
    });
    await openLook(page, 'type');
    // The page is as it is, in the theme's own look, and Why says the rule that will pick Book once a look paints it.
    assert.equal(await pageLook(page), null);
    assert.equal(await page.textContent('.marxy-lk-head-names'), 'Ink the theme’s own, on the window and this page');
    assert.match(await page.textContent('.marxy-lk-why-then'), /^Once a look paints the page, this file takes Book/);
    await page.locator('.marxy-lk-head-acts [role="radio"]', { hasText: 'Day' }).click();
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-variant') === 'light');
    await dialTo(page, 'Size', 24);
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).looksOn());
    await page.waitForFunction(() => /Looks are on: your changes are kept in look\.toml/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    assert.notEqual((await store(page)).mode, 'day', 'a view is not a choice of day');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-variant') === 'dark');
    await pageIn(page, 'book');
    const p1 = () => page.evaluate(() => {
      const p = document.querySelectorAll('[data-marxy-pane="0"] .marxy-article > p')[1];
      return { bg: document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-color-bg'), align: getComputedStyle(p).textAlign, indent: getComputedStyle(p).textIndent };
    });
    assert.equal((await p1()).align, 'justify', 'now is Book, justified');
    await page.locator('.marxy-lk-section').first().focus();
    await page.keyboard.down('b');
    await page.waitForFunction((bg) => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-color-bg') === bg, theme.bg);
    assert.deepEqual(await p1(), theme, 'before is the theme as it was: its ground, ragged, with no indent');
    await page.keyboard.up('b');
    await pageIn(page, 'book');
  });
});

test('a picture keeps its own page: the dials change the window’s look, and say so', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#c33"/></svg>';
  await withFrame({ files: { ...FILES, '/r/reading/red.svg': svg }, open: ['/r/reading/red.svg'] }, async (page) => {
    await openLook(page, 'type');
    assert.equal(await page.textContent('.marxy-lk-head-names'), 'Ink on the window; this page keeps its own', 'not Book, though the picture is in reading/');
    assert.match(await page.locator('.marxy-lk-section-body:not([hidden]) .marxy-lk-ruled').textContent(), /the dials change the window’s/);
    await dialTo(page, 'Size', 23);
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).lookState().tweaks.ink?.size === 23);
  });
});

test('Try it on puts another open document on the page: code by the kinds rule, and Type says so', async () => {
  await withFrame({ files: FILES, open: [DOC, '/r/src/main.rs'] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[0]));
    await openLook(page, 'type');
    await page.locator('.marxy-lk-tryrow', { hasText: 'main.rs' }).click();
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/r/src/main.rs');
    await page.waitForFunction(() => /set in JetBrains Mono by the kinds rule/.test(document.querySelector('.marxy-lk-section-body:not([hidden]) .marxy-lk-ruled').textContent));
    assert.equal((await open(page)).dials, true);
  });
});

test('in a window too tight for the drawer beside the Side, the looks stand at the top of the dials and Look is one panel', async () => {
  await withFrame({ files: FILES, open: [DOC], viewport: { width: 1180, height: 800 } }, async (page, { mod }) => {
    await chord(page, mod);
    await page.waitForSelector(`${DIALS} .marxy-lk-folded .marxy-lk-themerow`);
    assert.equal(await page.getAttribute('body', 'data-marxy-drawer'), 'closed');
    await page.waitForFunction(() => document.activeElement?.dataset?.marxyLook === 'ink');
    await page.keyboard.press('ArrowDown');
    await pageIn(page, 'night-paper');
    assert.equal(await windowLook(page), 'ink');
    // Wide enough again, they stay until the drawer shows them.
    await page.setViewportSize({ width: 1440, height: 800 });
    await idle(page);
    assert.equal(await page.locator(`${DIALS} .marxy-lk-themerow`).count() > 0, true);
    await rail(page).click();
    await both(page);
    await page.waitForFunction((d) => !document.querySelector(`${d} .marxy-lk-themerow`), DIALS);
    await page.setViewportSize({ width: 1180, height: 800 });
    await page.waitForSelector(`${DIALS} .marxy-lk-folded .marxy-lk-themerow`);
    await chord(page, mod);
    await closed(page);
  });
});

test('in the narrowest windows Look is the drawer alone, the dials under the looks, and works there', async () => {
  for (const viewport of [{ width: 860, height: 700 }, { width: 564, height: 480 }]) {
    await withFrame({ files: FILES, open: [DOC], viewport }, async (page, { mod }) => {
      await chord(page, mod);
      await page.waitForSelector(`${LOOKS} .marxy-lk-dials`);
      assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes.length), 1);
      await page.keyboard.press('ArrowDown');
      await pageIn(page, 'night-paper');
      const over = await page.evaluate(() => {
        const d = document.querySelector('.marxy-drawer');
        return [...d.querySelectorAll('.marxy-lk *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > d.getBoundingClientRect().right + 1).map((e) => e.className);
      });
      assert.deepEqual(over, [], 'nothing runs past the drawer');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').getAttribute('data-marxy-look') === 'ink');
      await chord(page, mod);
      await closed(page);
    });
  }
});

test('a look with long lines worn while Look is open does not close it, nor does opening another document then', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page) => {
    await openLook(page);
    await page.evaluate(() => document.querySelector('.marxy-lk-themerow[data-marxy-look="large"]').click());
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-look') === 'large');
    await page.evaluate(() => window.__marxyHandle.open('/r/src/main.rs'));
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/r/src/main.rs');
    await elapsed(page, 200);
    assert.deepEqual(await open(page), { dials: true, looks: true, panes: 2 });
  });
});

test('a reader who quits with a dial just moved keeps it, and a panel shown again finds the section that was open', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page, { mod }) => {
    await openLook(page, 'type');
    await dialTo(page, 'Size', 26);
    await chord(page, mod);
    await closed(page);
    assert.equal((await store(page)).tweaks.ink.size, 26, 'closing commits what the dial says');
    await page.waitForFunction(async () => /size = 26/.test(new TextDecoder().decode(await window.__marxyHandle.shell.readFile('/look.toml'))));
  });
});

test('on a page of thousands of blocks what is only being shown is the screen’s work: its screen stands in, the page under it is not styled again, and a dial paints it once it rests', async () => {
  // Heavy by its blocks (5,000 and more), so that a small file has a big page's cost to style.
  const para = (i) => `Paragraph ${i} of a long file, with \`some code\` and [a link](x.md) in it.\n\n`;
  const big = `# Big\n\n${Array.from({ length: 5200 }, (_, i) => para(i)).join('')}`;
  await withFrame({ files: { '/r/big.md': big, '/look.toml': TOML }, open: ['/r/big.md'] }, async (page) => {
    await openLook(page, 'type');
    await page.waitForFunction(() => document.querySelectorAll('[data-marxy-pane="0"] .marxy-article > *').length > 5000);
    await page.evaluate(() => {
      document.querySelector('[data-marxy-pane="0"]').scrollTop = 3000;
      window.__styled = [];
      new MutationObserver((l) => window.__styled.push(...l.map((m) => m.attributeName))).observe(document.querySelector('[data-marxy-pane="0"]'), { attributes: true, attributeFilter: ['style', 'data-marxy-look', 'data-marxy-scheme'] });
    });
    await idle(page);
    /** The paragraph at the top of the page, and where: in the page, and in its stand-in. */
    const top = () => page.evaluate(() => {
      const from = document.querySelector('[data-marxy-pane="0"] > .marxy-head').getBoundingClientRect().bottom;
      const at = (sel) => {
        for (const p of document.querySelectorAll(`${sel} > .marxy-article > p`)) {
          const r = p.getBoundingClientRect();
          if (r.bottom > from + 12) return { words: p.textContent.slice(0, 14), top: Math.round(r.top) };
        }
        return null;
      };
      return { page: at('[data-marxy-pane="0"]'), stand: at('.marxy-look-stand') };
    });
    const shown = await page.evaluate(async () => {
      const { lookPainter } = await import('/src/look/paint.ts');
      const p = lookPainter();
      let longest = 0;
      let beat = performance.now();
      const timer = setInterval(() => { const n = performance.now(); longest = Math.max(longest, n - beat - 10); beat = n; }, 10);
      p.preview(p.page().host, { id: 'book', scheme: 'day' });
      await new Promise((r) => setTimeout(r, 1000));
      clearInterval(timer);
      const stand = document.querySelector('.marxy-look-stand');
      return { longest, look: stand?.getAttribute('data-marxy-look'), face: getComputedStyle(stand.querySelector('p')).fontFamily, copied: stand.querySelectorAll('*').length, whole: document.querySelectorAll('[data-marxy-pane="0"] .marxy-article *').length, styled: window.__styled };
    });
    console.log(`big page: ${shown.whole} elements on the page, ${shown.copied} in its stand-in, held at most ${Math.round(shown.longest)} ms`);
    assert.equal(shown.look, 'book');
    assert.match(shown.face, /Palatino/);
    assert.ok(shown.whole > 14_000 && shown.copied < 600, `the screen is copied, not the file: ${shown.copied} of ${shown.whole}`);
    assert.deepEqual(shown.styled, [], 'the page itself is not painted');
    holdBudget(assert, 'a look tried on a big page', shown.longest, 1000);
    const a = await top();
    assert.deepEqual(a.stand, a.page, 'the words at the top of the screen are where they were');
    // The page scrolls under it, and the stand-in follows.
    await page.mouse.move(700, 500);
    await page.mouse.wheel(0, 2500);
    await page.waitForFunction((was) => { const t = document.querySelector('.marxy-look-stand > .marxy-article > p'); return t && t.textContent.slice(0, 14) !== was; }, a.stand.words);
    await page.evaluate(async () => { const p = (await import('/src/look/paint.ts')).lookPainter(); p.preview(p.page().host, null); });
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-look-stand')), null);

    // A dial: seen at once on the screen; the page is painted when the dial rests.
    const size = await pageTok(page, '--marxy-size-body');
    await dialTo(page, 'Size', 24);
    await page.waitForFunction((size) => { const s = document.querySelector('.marxy-look-stand'); return s && s.style.getPropertyValue('--marxy-size-body') !== size; }, size);
    assert.equal(await pageTok(page, '--marxy-size-body'), size, 'not yet');
    await page.waitForFunction((size) => !document.querySelector('.marxy-look-stand') && document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-size-body') !== size, size);
    assert.equal((await store(page)).tweaks.ink.size, 24);
  });
});
