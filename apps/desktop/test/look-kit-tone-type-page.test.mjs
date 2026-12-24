// The dials' Tone, Type and Page sections in WebKit. Dragging the tone puck changes the page beside, and the puck cannot
// rest in the dead band; each section's dials change the page and the look as the store merges it; a double-click returns a
// dial to the look's own value; the measure is set at its edge on the page.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { legible, merged, toneFromPad } from '../../../packages/theme/src/look.ts';
import { FACE_IDS } from '../../../packages/theme/src/looks.ts';
import { skip, withFrame } from './support/frame.mjs';
import { elapsed } from './support/kit.mjs';
import { dialTo, openLook, pageTok, store, tokChanged } from './support/look-kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const ESSAY = ['# On margins', '', 'A paragraph of an essay, long enough to wrap at least once in a column of the measure the look sets, and then some more words so it does, 1984 and 3,750.', '', 'And another one after it.', ''].join('\n');
const FILES = { '/r/essays/on-margins.md': ESSAY, '/look.toml': 'on = true\nlook = "paper"\nmode = "day"\n' };

const open = async (page, section) => {
  await openLook(page, section);
  await page.evaluate(async () => {
    window.__lookStore = await import('/src/look/store.ts');
  });
};
/** Waits for the store to hold `pred` of Paper's changes (a dial commits a few times a second). */
const committed = (page, src) =>
  page.waitForFunction((src) => {
    const t = window.__lookStore.lookState().tweaks.paper ?? {};
    return new Function('t', `return ${src}`)(t);
  }, src);
const dblDial = (page, label) => page.evaluate((label) => document.querySelector(`.marxy-lk-section-body:not([hidden]) input[aria-label="${label}"]`).dispatchEvent(new MouseEvent('dblclick', { bubbles: true })), label);
const at = async (page, sel, x, y) => {
  const b = await page.locator(sel).boundingBox();
  return [b.x + b.width * x, b.y + b.height * y];
};

test('dragging the tone puck repaints the page and the window, commits, and cannot rest in the dead band', async () => {
  await withFrame({ files: FILES, open: ['/r/essays/on-margins.md'] }, async (page) => {
    await open(page, 'tone');
    const bg0 = await pageTok(page, '--marxy-color-bg');
    assert.match(await page.locator('.marxy-lk-tone-words').innerText(), /^Paper: 98% light, a little warm$/);

    const [x0, y0] = await at(page, '.marxy-lk-tone-pad', 0.75, 0.25);
    const [x1, y1] = await at(page, '.marxy-lk-tone-pad', 0.95, 0.16);
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move(x1, y1, { steps: 4 });
    await page.mouse.up();
    await tokChanged(page, '--marxy-color-bg', bg0);
    assert.deepEqual(await at(page, '.marxy-lk-tone-pad', 0.75, 0.25), [x0, y0], 'the pad stays under the pointer while what it says changes above it');
    // The page shows the change before the store has it, and the window with it: the look is worn by both.
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--marxy-color-bg') === document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-color-bg'));
    await committed(page, 't.day !== undefined && t.day.l < 0.9');
    const s1 = await store(page);
    assert.ok(Math.abs(s1.tweaks.paper.day.l - 0.84) < 0.01, JSON.stringify(s1.tweaks.paper.day));
    assert.ok(s1.tweaks.paper.day.h === 82 && s1.tweaks.paper.day.c > 0.04, 'warm, as far right as the pad goes');
    assert.equal(merged(s1, 'paper').day.l, s1.tweaks.paper.day.l);

    // A point in the band: the puck lands outside it.
    let yBand = 0;
    for (let y = 0.3; y < 0.8; y += 0.005) if (!legible(toneFromPad(0.5, y))) yBand = y;
    assert.ok(yBand > 0, 'the pad has a dead band at its centre');
    assert.equal(legible(toneFromPad(0.5, yBand)), false);
    const [bx, by] = await at(page, '.marxy-lk-tone-pad', 0.5, yBand);
    await page.mouse.click(bx, by);
    await committed(page, 't.day !== undefined && t.day.l < 0.8');
    const s2 = await store(page);
    assert.ok(legible(s2.tweaks.paper.day), `the stored tone is legible: ${JSON.stringify(s2.tweaks.paper.day)}`);
    assert.notEqual(s2.tweaks.paper.day.l, Number(toneFromPad(0.5, yBand).l.toFixed(3)), 'pushed out of the band');
    const puck = await page.evaluate(() => {
      const p = document.querySelector('.marxy-lk-tone-puck');
      return Number.parseFloat(p.style.top) / 100;
    });
    assert.ok(legible(toneFromPad(0.5, puck)), 'the puck is drawn outside the band');
    assert.equal((await page.locator('.marxy-lk-tone-band').textContent()).replace(/\s/g, ' '), 'no ink reaches 7 : 1 here');

    // Double-click: the look's own day tone.
    const [cx, cy] = await at(page, '.marxy-lk-tone-pad', 0.3, 0.2);
    await page.mouse.dblclick(cx, cy);
    await committed(page, 't.day === undefined');
    await page.waitForFunction((bg) => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-color-bg') === bg, bg0);
  });
});

test('at night: the puck sets the night tone; named tones set the tone; the band is drawn on the pad', async () => {
  await withFrame({ files: FILES, open: ['/r/essays/on-margins.md'] }, async (page) => {
    await open(page, 'tone');
    await page.locator('.marxy-lk-tone-chip', { hasText: 'Sepia' }).click();
    await committed(page, 't.day !== undefined && Math.abs(t.day.l - 0.905) < 0.002');
    assert.equal(await page.locator('.marxy-lk-tone-chip[aria-pressed="true"]').innerText(), 'Sepia');
    assert.match(await page.locator('.marxy-lk-tone-words').innerText(), /^Sepia: 91% light/);
    await page.locator('.marxy-lk-tone-dot[title="Mist"]').click();
    await committed(page, 't.day !== undefined && t.day.h === 250');

    await page.locator('.marxy-lk-head-acts [role="radio"]', { hasText: 'Night' }).click();
    await page.waitForFunction(() => document.querySelector('.marxy-lk-tone-col .marxy-lk-h').textContent === 'Page tone at night');
    const bg0 = await pageTok(page, '--marxy-color-bg');
    const [x, y] = await at(page, '.marxy-lk-tone-pad', 0.1, 0.92);
    await page.mouse.click(x, y);
    await tokChanged(page, '--marxy-color-bg', bg0);
    await committed(page, 't.night !== undefined && t.night.h === 250');
    const s = await store(page);
    assert.ok(legible(s.tweaks.paper.night));
    assert.equal(s.tweaks.paper.day.h, 250, 'the day tone is untouched');

    // The band is hatched: across it the strokes jump from dark to light; across paper white the field runs smooth.
    const jumps = await page.evaluate(() => {
      const cv = document.querySelector('.marxy-lk-tone-field');
      const g = cv.getContext('2d');
      const row = (fy) => {
        const d = g.getImageData(0, Math.round(cv.height * fy), cv.width, 1).data;
        let n = 0;
        for (let i = 4; i < d.length; i += 4) if (Math.abs(d[i] + d[i + 1] + d[i + 2] - d[i - 4] - d[i - 3] - d[i - 2]) > 60) n++;
        return n;
      };
      const band = Number.parseFloat(document.querySelector('.marxy-lk-tone-band').style.top) / 100;
      return { band: row(band), top: row(0.05) };
    });
    assert.ok(jumps.band >= 10 && jumps.top <= 2, JSON.stringify(jumps));
  });
});

test('Tone: ink and accent change the page and the merged look; double-click resets', async () => {
  await withFrame({ files: FILES, open: ['/r/essays/on-margins.md'] }, async (page) => {
    await open(page, 'tone');
    const text0 = await pageTok(page, '--marxy-color-text');
    await dialTo(page, 'Ink', 8);
    await tokChanged(page, '--marxy-color-text', text0);
    assert.equal(await page.locator('.marxy-lk-tone-dials .marxy-lk-dial-v').first().innerText(), '8.0 : 1');
    await committed(page, 't.ink === 8');
    assert.equal(merged(await store(page), 'paper').ink, 8);
    await dblDial(page, 'Ink');
    await committed(page, 't.ink === undefined');
    await page.waitForFunction((v) => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-color-text') === v, text0);

    const acc0 = await pageTok(page, '--marxy-color-accent');
    const [x, y] = await at(page, '.marxy-lk-tone-hue', 0.1, 0.5);
    await page.mouse.click(x, y);
    await tokChanged(page, '--marxy-color-accent', acc0);
    await committed(page, 't.accent !== undefined && Math.abs(t.accent - 36) <= 2');
    assert.ok(Math.abs(merged(await store(page), 'paper').accent - 36) <= 2);
    assert.match(await page.locator('.marxy-lk-tone-accent .marxy-lk-dial-v').innerText(), /^red, 3\d°$/);
    await page.locator('.marxy-lk-tone-hue').dblclick();
    await committed(page, 't.accent === undefined');
    await page.waitForFunction(() => document.querySelector('.marxy-lk-tone-accent .marxy-lk-dial-v').textContent === 'blue, 258°');
  });
});

test('Type: face, size, leading, weights, step, heading face, style and capitals reach the page and the store', async () => {
  await withFrame({ files: FILES, open: ['/r/essays/on-margins.md'] }, async (page) => {
    await open(page, 'type');
    const faceNames = await page.locator('.marxy-lk-type-facename').evaluateAll((els) => els.map((e) => [e.textContent, e.style.fontFamily]));
    assert.equal(faceNames.length, FACE_IDS.length);
    assert.ok(faceNames.every(([, f]) => f.length > 0), 'each face is set in itself');
    await page.locator('.marxy-lk-type-face', { hasText: 'Georgia' }).click();
    await page.waitForFunction(() => /^Georgia/.test(document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-font-text')));
    await committed(page, "t.face === 'georgia'");

    const cases = [
      ['Size', 26, '--marxy-size-body', 'size'],
      ['Leading', 1.8, '--marxy-line-box', 'lead'],
      ['Weight', 500, '--marxy-weight-body', 'weight'],
    ];
    for (const [label, v, tok, key] of cases) {
      const before = await pageTok(page, tok);
      await dialTo(page, label, v);
      await tokChanged(page, tok, before);
      await committed(page, `t.${key} === ${v}`);
      assert.equal(merged(await store(page), 'paper')[key], v);
    }
    await dialTo(page, 'Heading weight', 760);
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-weight-heading') === '760');
    await dialTo(page, 'Step between heading levels', 1.35);
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-scale-ratio') === '1.35');
    await page.locator('.marxy-lk-type-select').selectOption('hyper');
    await page.waitForFunction(() => /Atkinson/.test(document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-font-heading')));
    await page.locator('[aria-label="Heading style"] [role="radio"]', { hasText: 'Italic' }).click();
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-heading-style') === 'italic');
    await page.locator('.marxy-lk-section-body:not([hidden]) [aria-label="Headings in capitals"]').click();
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-heading-case') === 'uppercase');
    await committed(page, "t.headWeight === 760 && t.scale === 1.35 && t.headFace === 'hyper' && t.headStyle === 'italic' && t.caps === true");
    const m = merged(await store(page), 'paper');
    assert.deepEqual([m.headWeight, m.scale, m.headFace, m.headStyle, m.caps], [760, 1.35, 'hyper', 'italic', true]);

    // Back to the text's face; a double-click returns the size.
    await page.locator('.marxy-lk-type-select').selectOption('');
    await committed(page, 't.headFace === undefined');
    await dblDial(page, 'Size');
    await committed(page, 't.size === undefined');
    await page.waitForFunction(() => document.querySelector('.marxy-lk-section-body:not([hidden]) input[aria-label="Size"]').value === '20');

    // The dials follow the look when it changes elsewhere (the pop-over, undo).
    await page.evaluate(async () => {
      const s = await import('/src/look/store.ts');
      const st = s.lookState();
      s.setLookState({ ...st, tweaks: { ...st.tweaks, paper: { ...st.tweaks.paper, size: 30, caps: false } } });
    });
    await page.waitForFunction(() => document.querySelector('.marxy-lk-section-body:not([hidden]) input[aria-label="Size"]').value === '30');
    assert.equal(await page.locator('.marxy-lk-section-body:not([hidden]) [aria-label="Headings in capitals"]').getAttribute('aria-checked'), 'false');
  });
});

test('Page: measure (45 to 80, its rule shown while held), paragraphs, alignment and figures', async () => {
  await withFrame({ files: FILES, open: ['/r/essays/on-margins.md'] }, async (page) => {
    await open(page, 'page');
    const range = page.locator('.marxy-lk-section-body:not([hidden]) input[aria-label="Measure"]');
    assert.deepEqual([await range.getAttribute('min'), await range.getAttribute('max')], ['45', '80']);
    await range.dispatchEvent('pointerdown');
    await dialTo(page, 'Measure', 50);
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-measure-chars') === '50');
    await page.waitForFunction(() => {
      const r = document.querySelector('.marxy-lk-measure');
      return r && !r.hidden && r.hasAttribute('data-marxy-held') && r.textContent.includes('50 characters');
    });
    await range.dispatchEvent('pointerup');
    await page.waitForFunction(() => !document.querySelector('.marxy-lk-measure').hasAttribute('data-marxy-held'));
    await committed(page, 't.measure === 50');
    assert.equal(merged(await store(page), 'paper').measure, 50);

    const seg = (label, text) => page.locator(`.marxy-lk-section-body:not([hidden]) [aria-label="${label}"] [role="radio"]`, { hasText: text }).click();
    await seg('Paragraphs', 'Indented');
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-paragraph-indent') === '1.4em');
    await seg('Alignment', 'Justified');
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-justify') === '1');
    await seg('Figures', 'Old style');
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-figures') === 'oldstyle-nums');
    await committed(page, "t.para === 'indent' && t.align === 'justify' && t.figures === 'old'");
    const m = merged(await store(page), 'paper');
    assert.deepEqual([m.para, m.align, m.figures], ['indent', 'justify', 'old']);
    assert.match(await page.locator('.marxy-lk-section-body:not([hidden])').innerText(), /only at 45 characters or more/);
    assert.match(await page.locator('.marxy-lk-section-body:not([hidden])').innerText(), /articles only/);

    await dblDial(page, 'Measure');
    await committed(page, 't.measure === undefined');
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').style.getPropertyValue('--marxy-measure-chars') === '66');
    assert.equal(await range.inputValue(), '66');
  });
});

test('Large print sets lines too long for a Side beside the page: the dials stand under the looks in the drawer, and its Ink opens at 21 : 1', async () => {
  await withFrame({ files: { ...FILES, '/look.toml': 'on = true\nlook = "large"\nmode = "day"\n' }, open: ['/r/essays/on-margins.md'] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.frame().left.openExtra('look'));
    await page.waitForSelector('.marxy-drawer .marxy-lk-dials');
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes.length), 1, 'no Side was made');
    assert.equal(await page.locator('.marxy-drawer .marxy-lk-themerow').count() > 20, true, 'the looks above them');
    const ink = await page.evaluate(() => {
      const i = document.querySelector('.marxy-drawer .marxy-lk-dials input[aria-label="Ink"]');
      return { max: i.max, value: i.value };
    });
    assert.deepEqual(ink, { max: '21', value: '21' }, 'its own contrast, not cut to 18');
  });
});

test('the measure is set at its edge on the page: the grip dragged in makes a shorter line, and an edge is drawn only on prose', async () => {
  await withFrame({ files: { ...FILES, '/r/essays/main.rs': 'fn main() {}\n' }, open: ['/r/essays/on-margins.md'] }, async (page) => {
    assert.equal(await page.locator('.marxy-lk-measure').count(), 0, 'nothing on the page until Look is open');
    await open(page, 'tone');
    await page.waitForFunction(() => !document.querySelector('.marxy-lk-measure').hidden);
    const edge = await page.evaluate(() => ({ rule: document.querySelector('.marxy-lk-measure').getBoundingClientRect().left, p: document.querySelector('[data-marxy-pane="0"] .marxy-article > p').getBoundingClientRect().right }));
    assert.ok(Math.abs(edge.rule - edge.p) <= 1, `the line stands at the column's end: ${JSON.stringify(edge)}`);
    const [x, y] = await at(page, '.marxy-lk-measure-handle', 0.5, 0.5);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 80, y, { steps: 5 });
    await page.waitForFunction(() => document.querySelector('.marxy-lk-measure').hasAttribute('data-marxy-held'));
    await page.mouse.up();
    await committed(page, 't.measure !== undefined && t.measure < 62 && t.measure >= 45');
    const { measure } = (await store(page)).tweaks.paper;
    await page.waitForFunction((n) => document.querySelector('.marxy-lk-measure-n').textContent === `${n} characters`, measure);
    // The page is set to it, and the edge follows the column in.
    await page.waitForFunction((was) => document.querySelector('.marxy-lk-measure').getBoundingClientRect().left < was - 30, edge.rule);
    await page.evaluate(() => window.__marxyHandle.open('/r/essays/main.rs'));
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"]').getAttribute('data-marxy-kind') === 'code' && document.querySelector('.marxy-lk-measure').hidden);
    await page.keyboard.press('Control+Alt+t');
    await page.waitForFunction(() => document.querySelector('.marxy-lk-measure') === null);
  });
});

test('a measure drag the system cancels lets go of the measure, as a release does', async () => {
  await withFrame({ files: FILES, open: ['/r/essays/on-margins.md'] }, async (page) => {
    await open(page, 'type');
    await page.waitForSelector('.marxy-lk-measure-handle');
    await page.evaluate(() => {
      const h = document.querySelector('.marxy-lk-measure-handle');
      const r = h.getBoundingClientRect();
      const at = (type, dx) => h.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, clientX: r.left + dx, clientY: r.top + 2 }));
      at('pointerdown', 0);
      at('pointermove', -60);
    });
    await page.waitForFunction(() => document.querySelector('.marxy-lk-measure').hasAttribute('data-marxy-held'));
    await page.evaluate(() => document.querySelector('.marxy-lk-measure-handle').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 7 })));
    await page.waitForFunction(() => !document.querySelector('.marxy-lk-measure').hasAttribute('data-marxy-held'), null, { timeout: 2000 });
    const held = await pageTok(page, '--marxy-measure-chars');
    await page.evaluate(() => {
      const h = document.querySelector('.marxy-lk-measure-handle');
      h.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientX: h.getBoundingClientRect().left + 80, clientY: 0 }));
    });
    await elapsed(page, 200);
    assert.equal(await pageTok(page, '--marxy-measure-chars'), held, 'a move after the cancel no longer drags');
  });
});

test('an image in a sample page is not asked for', async () => {
  await withFrame({ files: FILES, open: ['/r/essays/on-margins.md'] }, async (page) => {
    await page.evaluate(() => performance.setResourceTimingBufferSize(10_000));
    await page.evaluate(async () => {
      const { fillLookPage } = await import('/src/render/look-page.ts');
      const article = document.createElement('article');
      document.body.append(article);
      await fillLookPage(article, 'A chart: ![a chart](./sample-only-chart.png)\n');
      window.__sampleArticle = article;
    });
    // The span in which an image the page named would have been asked for.
    await elapsed(page, 300);
    const got = await page.evaluate(() => {
      const article = window.__sampleArticle;
      return {
        imgs: [...article.querySelectorAll('img')].filter((i) => i.getAttribute('src')).length,
        asked: performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /sample-only-chart/.test(n)),
      };
    });
    assert.deepEqual(got, { imgs: 0, asked: [] });
  });
});
