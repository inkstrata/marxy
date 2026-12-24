// Look's looks in WebKit: a list in the drawer, each row drawn in its own look; a row under the arrows or the pointer at
// rest is shown on the page alone and nothing is written; `l` or a click wears it on the window; Enter opens its verbs; `n`
// keeps the look the page wears, and a rule that gave it follows. Colours sets any colour by hand, held to its floor.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';
import { elapsed, idle } from './support/kit.mjs';
import { dialTo, openLook, pageIn, pageLook, seeing, store as state, windowLook } from './support/look-kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const PLAN = ['# Plan', '', 'A plan of the reader’s own, long enough to wrap in the column of the measure a look sets.', '', '```js', 'const answer = 42; // a comment', '```', ''].join('\n');
const FILES = { '/r/plans/plan.md': PLAN };
const INK = { ...FILES, '/look.toml': 'on = true\nlook = "ink"\nmode = "night"\n' };
/** WCAG 2.2 contrast of two #rrggbb colours. */
function contrast(a, b) {
  const lum = (h) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const store = (page) => page.evaluate(async () => {
  const s = await import('/src/look/store.ts');
  return { on: s.looksOn(), id: s.lookState().id, pins: s.lookState().tweaks[s.lookState().id]?.pins ?? null };
});
const row = (id) => `.marxy-lk-themerow[data-marxy-look="${id}"]`;
const writes = (page) => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => /^write/.test(c.method) && /look/.test(String(c.args[0]))).length);

test('the looks: dark and light, each row its name and what it is, drawn in its own appearance; the arrows show one on the page alone, l wears it', async () => {
  await withFrame({ files: FILES, open: ['/r/plans/plan.md'] }, async (page) => {
    await openLook(page);
    const s = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.marxy-lk-themerow')];
      const ink = document.querySelector('.marxy-lk-themerow[data-marxy-look="ink"]');
      const book = document.querySelector('.marxy-lk-themerow[data-marxy-look="book"]');
      const lum = (c) => {
        const [r, g, b] = c.match(/\d+/g).slice(0, 3).map(Number);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      return {
        inDrawer: ink.closest('.marxy-drawer') !== null,
        groups: [...document.querySelectorAll('.marxy-lk-group-h')].map((h) => h.textContent),
        ids: rows.map((r) => r.dataset.marxyLook),
        names: rows.slice(0, 5).map((r) => r.querySelector('.marxy-lk-row-name').firstChild.textContent),
        line: ink.querySelector('.marxy-lk-row-line').textContent,
        mark: ink.querySelector('.marxy-lk-row-marks').textContent,
        chosen: rows.filter((r) => r.getAttribute('aria-selected') === 'true').map((r) => r.dataset.marxyLook),
        inkBg: getComputedStyle(ink).backgroundColor,
        pageBg: getComputedStyle(document.documentElement).backgroundColor,
        bookLight: lum(getComputedStyle(book).backgroundColor) > 180,
        inkDark: lum(getComputedStyle(ink).backgroundColor) < 60,
        focused: document.activeElement?.dataset?.marxyLook ?? null,
        try: [...document.querySelectorAll('.marxy-lk-try-name')].map((t) => t.textContent),
        foot: document.querySelector('.marxy-l-foot').textContent,
      };
    });
    assert.ok(s.inDrawer, 'the list is in the drawer');
    assert.deepEqual(s.groups, ['Dark', 'Light', 'Try it on']);
    assert.deepEqual(s.names, ['Ink', 'Night', 'Midnight', 'Black', 'Ember'], 'Ink and Night first, then a cool dark, a true black and a dark with red');
    for (const id of ['polar', 'fjord', 'warm', 'solarized', 'gruvbox', 'rose-pine', 'catppuccin', 'high-contrast', 'paper', 'book', 'newsprint', 'mint', 'dim']) assert.ok(s.ids.includes(id), id);
    assert.match(s.line, /Paper by day/);
    assert.deepEqual(s.chosen, ['ink'], 'the theme in force is Ink, by default');
    assert.equal(s.mark, 'worn');
    assert.ok(s.inkDark && s.bookLight, 'each row in the appearance it is known by');
    assert.equal(s.inkBg, s.pageBg, 'Ink’s row is drawn on Ink’s own page');
    assert.equal(s.focused, 'ink', 'the keys start on the look worn');
    assert.deepEqual(s.try, ['plan.md', 'The specimen', 'Fit']);
    assert.match(s.foot, /l wear it.*n save as new.*b before.*Esc the page/, 'the list’s keys are in the drawer’s foot');
    assert.equal(await pageLook(page), null, 'opening Look shows and changes nothing');

    // The arrow shows a look on the page alone; nothing is worn until l.
    await page.keyboard.press('ArrowDown');
    await pageIn(page, 'night-paper');
    assert.equal(await seeing(page), 'Seeing Night · l wears it · Esc', 'the page’s head says what it shows');
    assert.deepEqual(await store(page), { on: false, id: 'ink', pins: null });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[data-marxy-pane="0"]').hasAttribute('data-marxy-look'));
    assert.equal(await seeing(page), null);
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-marxy-look')), null, 'the theme paints the window as before');

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('l');
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).looksOn());
    const worn = (await store(page)).id;
    assert.equal(worn, 'midnight', 'l wore the row shown');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-look') === 'midnight');
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-lk-themerow[aria-selected="true"]').dataset.marxyLook), 'midnight');
    await page.waitForFunction(() => /Looks are on: your changes are kept in look\.toml/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));

    // A light look chosen is seen light, whatever the hour: the window turns to day.
    await page.evaluate((sel) => document.querySelector(sel).click(), row('book'));
    await page.waitForFunction(() => document.documentElement.getAttribute('data-marxy-variant') === 'light');
    assert.equal((await state(page)).mode, 'day');
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-lk-shelf-foot').textContent), 'Save as new…');
  });
});

test('the pointer: a look is shown once the pointer rests on its row, one straight to the next, on the page and not the window; leaving the list lets it go; nothing is written', async () => {
  await withFrame({ files: INK, open: ['/r/plans/plan.md'] }, async (page) => {
    await openLook(page);
    await pageIn(page, 'ink');
    const wrote = await writes(page);
    await page.evaluate(() => {
      const host = document.querySelector('[data-marxy-pane="0"]');
      window.__seen = [];
      new MutationObserver(() => {
        const id = host.getAttribute('data-marxy-look');
        if (window.__seen.at(-1) !== id) window.__seen.push(id);
      }).observe(host, { attributes: true, attributeFilter: ['data-marxy-look'] });
    });
    const boxes = await page.evaluate(() =>
      ['night-paper', 'midnight', 'black'].map((id) => {
        const b = document.querySelector(`.marxy-lk-themerow[data-marxy-look="${id}"]`).getBoundingClientRect();
        return { x: b.left + b.width / 2, top: b.top, bottom: b.bottom };
      }),
    );
    // Swept over without a rest, no row is shown but the one the pointer stops on.
    for (const b of boxes) await page.mouse.move(b.x, b.top + 8);
    await pageIn(page, 'black');
    assert.deepEqual(await page.evaluate(() => window.__seen), ['black'], 'a sweep paints nothing on its way');
    assert.equal(await windowLook(page), 'ink', 'the window keeps the look it wears');
    await page.mouse.move(boxes[1].x, boxes[1].top + 8, { steps: 4 });
    await pageIn(page, 'midnight');
    await page.mouse.move(700, 400);
    await pageIn(page, 'ink');
    assert.deepEqual(await page.evaluate(() => window.__seen), ['black', 'midnight', 'ink'], 'one look straight to the next, then back');
    await elapsed(page, 700);
    assert.equal(await writes(page), wrote, 'nothing was written');
    assert.equal((await state(page)).id, 'ink');
  });
});

test('Enter opens a look’s verbs, and a right-click the same: wear, save as new, copy its file; Remove only for one of the reader’s own', async () => {
  await withFrame({ files: INK, open: ['/r/plans/plan.md'] }, async (page) => {
    await openLook(page);
    const rows = () => page.evaluate(() => [...document.querySelectorAll('.marxy-verb-menu [role="menuitem"]')].map((r) => (r.querySelector('.marxy-verb-title') ?? r).textContent.trim()));
    await page.keyboard.press('Enter');
    await page.waitForSelector('.marxy-verb-menu');
    const menu = await rows();
    assert.ok(/Wear/.test(menu[0]) && /Save as new/.test(menu[1]) && /Copy its file/.test(menu[2]), JSON.stringify(menu));
    assert.equal(menu.length, 3, 'a look that ships, unchanged, has nothing to undo or remove');
    await page.keyboard.press('Escape');
    await page.keyboard.press('n');
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'A name for the new look');
    await page.keyboard.type('Harbour');
    await page.keyboard.press('Enter');
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).lookState().mine.length === 1);
    assert.equal((await state(page)).id, 'mine-harbour', 'no rule gave the page its look: the window wears the new one');
    await page.waitForFunction(() => document.activeElement?.dataset?.marxyLook === 'mine-harbour');
    await page.click(row('mine-harbour'), { button: 'right' });
    await page.waitForSelector('.marxy-verb-menu');
    const own = await rows();
    assert.ok(own.some((r) => /^Remove/.test(r)), JSON.stringify(own));
    await page.locator('.marxy-verb-menu [role="menuitem"]', { hasText: 'Remove' }).click();
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).lookState().mine.length === 0);
  });
});

test('a look saved from a page a rule gives keeps to that page: the rule names the new theme and the window keeps what it wears', async () => {
  const files = { ...INK, '/r/reading/on-margins.md': PLAN };
  await withFrame({ files, open: ['/r/reading/on-margins.md'] }, async (page) => {
    await openLook(page, 'type');
    await pageIn(page, 'book');
    assert.equal(await page.textContent('.marxy-l-subject'), 'Ink on the window · Book on this page');
    assert.equal(await page.textContent('.marxy-lk-head-names'), 'Book on this page, by a rule');
    await dialTo(page, 'Size', 25);
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).lookState().tweaks.book?.size === 25);
    await page.focus(row('ink'));
    await page.keyboard.press('n');
    await page.fill('.marxy-lk-shelf-foot input', 'Harbour');
    await page.keyboard.press('Enter');
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).lookState().mine.length === 1);
    const s = await state(page);
    assert.equal(s.mine[0].face, 'palatino', 'made from Book, the look the page wears');
    assert.equal(s.mine[0].size, 25, 'with the change made to it');
    assert.equal(s.tweaks.book, undefined, 'and Book is as it ships again');
    assert.equal(s.id, 'ink', 'the window keeps what it wears');
    const rule = s.userRules.find((r) => r.id === 'reading');
    assert.deepEqual([rule.label, rule.set], ['Files in reading/ use Harbour', { look: 'mine-harbour' }]);
    await pageIn(page, 'mine-harbour');
    assert.equal(await windowLook(page), 'ink');
    await page.evaluate(async () => (await import('/src/look/store.ts')).flushLooks());
    await idle(page);
    const file = await page.evaluate(async () => new TextDecoder().decode(await window.__marxyHandle.shell.readFile('/look.toml')));
    assert.match(file, /Files in reading\/ use Harbour/);
  });
});

test('Colours: a colour set by hand is pinned and painted; one under its floor is held to it, and the note says so', async () => {
  await withFrame({ files: { ...FILES, '/look.toml': 'on = true\nlook = "ink"\nmode = "night"\n' }, open: ['/r/plans/plan.md'] }, async (page) => {
    await openLook(page, 'colours');
    await page.waitForSelector('.marxy-lk-colour-hex');
    const setHex = (label, v) =>
      page.evaluate(
        ({ label, v }) => {
          const i = document.querySelector(`.marxy-lk-colour-hex[aria-label="${label}: a hex colour"]`);
          i.value = v;
          i.dispatchEvent(new Event('change', { bubbles: true }));
        },
        { label, v },
      );
    await setHex('Links', '#e0a060');
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-color-accent') === '#e0a060');
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).lookState().tweaks.ink?.pins?.night?.accent === '#e0a060');

    // A text colour far under 7 : 1 on Ink's night page is walked up to it, keeping its hue, and said to be held.
    await setHex('Text', '#3a3833');
    await page.waitForFunction(() => document.querySelector('.marxy-lk-colour-note[data-marxy-held]'));
    const r = await page.evaluate(() => {
      const n = document.querySelector('[data-marxy-pane="0"]');
      return { text: n.style.getPropertyValue('--marxy-color-text'), bg: n.style.getPropertyValue('--marxy-color-bg'), note: document.querySelector('.marxy-lk-colour-note[data-marxy-held]').textContent };
    });
    r.ratio = contrast(r.text, r.bg);
    assert.ok(r.ratio >= 7, `the text holds 7 : 1 (${r.ratio})`);
    assert.match(r.note, /^held: #3a3833 fell under 7 : 1$/);

    // All colours as drawn takes the reader's colours back.
    await page.evaluate(() => [...document.querySelectorAll('.marxy-lk-colours-head .marxy-lk-link')].find((b) => b.textContent === 'all colours as drawn').click());
    await page.waitForFunction(async () => !(await import('/src/look/store.ts')).lookState().tweaks.ink?.pins);
  });
});
