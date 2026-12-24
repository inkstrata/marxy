// The specimen and Fit in WebKit, each a sheet over the window from Look's "Try it on". The specimen is one long proof, not
// a grid; Fit sets the reader's own passage two ways and changes nothing until it is kept.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
import { idle } from './support/kit.mjs';
import { openLook, pageIn } from './support/look-kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const PARA = (n) => `Paragraph ${n} of the plan runs long enough to wrap more than once in a column of the measure a look sets, so that Fit has a passage of the reader's own to set and the canvas has something to scroll through.`;
const PLAN = ['# Plan', '', ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((n) => [PARA(n), '']), '## After', '', PARA(11), ''].join('\n');
const FILES = { '/r/plans/plan.md': PLAN, '/look.toml': 'on = true\nlook = "paper"\nmode = "day"\n' };

const openSheet = async (page, name) => {
  await openLook(page);
  await page.locator('.marxy-lk-tryrow', { hasText: name }).click();
  await page.waitForSelector('.marxy-lk-sheet[open]');
};
const stateJson = (page) => page.evaluate(async () => JSON.stringify((await import('/src/look/store.ts')).lookState()));

test('the specimen, from Try it on, is one proof: every kind after the last at its true width, languages last, all coloured, in the look the page wears', async () => {
  await withFrame({ files: FILES, open: ['/r/plans/plan.md'] }, async (page) => {
    await openSheet(page, 'The specimen');
    await page.waitForSelector('.marxy-lk-galley-langh');
    await page.waitForFunction(() => document.querySelectorAll('.marxy-lk-galley-langh').length === 8);
    // Every block coloured: a page filled before it was in the document lost its colour to the highlighter's drop.
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-lk-galley pre > code')].every((c) => c.dataset.marxyDone === 'highlight'));
    const s = await page.evaluate(() => {
      const secs = [...document.querySelectorAll('.marxy-lk-galley-sec')];
      const last = secs.at(-1);
      const boxes = secs.map((x) => x.querySelector('.marxy-lk-galley-page').getBoundingClientRect());
      return {
        names: secs.map((x) => x.querySelector('.marxy-lk-galley-name').textContent),
        heads: [...last.querySelectorAll('.marxy-lk-galley-langh')].map((h) => h.textContent),
        ks: [...last.querySelectorAll('[data-marxy-lang]')].map((d) => {
          const k = d.querySelector('.marxy-tok-keyword');
          return k ? getComputedStyle(k).color : null;
        }),
        lefts: boxes.map((b) => Math.round(b.left)),
        stacked: boxes.every((b, i) => i === 0 || b.top >= boxes[i - 1].bottom),
        width: Math.round(boxes[1].width),
        scrolls: document.querySelector('.marxy-lk-galley').scrollHeight > document.querySelector('.marxy-lk-galley').clientHeight,
      };
    });
    assert.deepEqual(s.names, ['Prose', 'Code', 'Data', 'Table', 'Log', 'Patch', 'Talk', 'Languages']);
    assert.deepEqual(s.heads, ['Rust', 'Python', 'Go', 'TypeScript', 'JavaScript', 'SQL', 'Shell', 'CSS'], 'its eight languages, in order');
    const ks = s.ks.filter(Boolean);
    assert.ok(ks.length >= 7, `a keyword in at least seven of them: ${JSON.stringify(s.ks)}`);
    assert.equal(new Set(ks).size, ks.length, `each in its own keyword colour: ${JSON.stringify(s.ks)}`);
    assert.equal(new Set(s.lefts).size, 1, `one column, not a grid: ${s.lefts}`);
    assert.ok(s.stacked, 'each page below the last');
    assert.ok(s.width >= 500, `a page at a readable width: ${s.width}`);
    assert.ok(s.scrolls, 'the proof is read by scrolling');

    // The proof's own index is a place in the proof: scrolled to, the proof kept.
    await page.evaluate(() => [...document.querySelectorAll('.marxy-lk-galley-to')].find((b) => b.textContent === 'Table').click());
    await page.waitForFunction(() => {
      const g = document.querySelector('.marxy-lk-galley');
      const t = document.querySelector('.marxy-lk-galley-sec[data-marxy-kind="table"]');
      return Math.abs(t.getBoundingClientRect().top - g.getBoundingClientRect().top) < 60;
    });
    assert.ok(await page.evaluate(() => document.querySelector('.marxy-lk-galley-sec[data-marxy-kind="table"]').hasAttribute('data-marxy-on')));

    // The look is the page's own, and Esc goes back to it with nothing changed.
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-lk-galley-sec .marxy-lk-leaf').getAttribute('data-marxy-look')), 'paper');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.marxy-lk-sheet'));
    assert.ok(await page.evaluate(() => document.querySelector('[data-marxy-side-panel="look"]') !== null), 'Look is still open behind it');
  });
});

test('at 1180 x 720 the specimen keeps each page at its width and scrolls', async () => {
  await withFrame({ files: FILES, open: ['/r/plans/plan.md'], viewport: { width: 1180, height: 720 } }, async (page) => {
    await openSheet(page, 'The specimen');
    await page.waitForSelector('.marxy-lk-galley-sec');
    await idle(page);
    const s = await page.evaluate(() => {
      const g = document.querySelector('.marxy-lk-galley');
      return { scrolls: g.scrollHeight > g.clientHeight, page: document.querySelector('.marxy-lk-galley-page').getBoundingClientRect() };
    });
    assert.ok(s.scrolls, 'the proof scrolls');
    assert.ok(s.page.width >= 400 && s.page.height >= 190, `a page keeps a readable size: ${JSON.stringify(s.page)}`);
  });
});

const fitStep = (page) => page.evaluate(() => document.querySelector('.marxy-lk-fit-step')?.textContent ?? null);
const fitDone = (page) => page.evaluate(() => !document.querySelector('.marxy-lk-fit-summary').hidden);

test('Fit runs from the first round to the summary by keys alone, changes nothing until kept, and keeps a look when asked', async () => {
  await withFrame({ files: FILES, open: ['/r/plans/plan.md'] }, async (page) => {
    const before = await stateJson(page);
    await openSheet(page, 'Fit');
    await page.waitForSelector('.marxy-lk-fit .marxy-lk-fit-side .marxy-article p');
    assert.match(await page.evaluate(() => document.querySelector('.marxy-lk-fit-side .marxy-article').textContent), /of the plan runs long enough/, 'the passage is the reader’s own');
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-lk-fit-q').textContent), 'Which size is easier to read?');
    assert.equal(await fitStep(page), 'Comparison 1 of 3');
    const sides = await page.evaluate(() => [...document.querySelectorAll('.marxy-lk-fit-side .marxy-lk-leaf')].map((l) => l.style.getPropertyValue('--marxy-size-body')));
    assert.notEqual(sides[0], sides[1], 'the two sides differ in size');
    assert.ok(await page.evaluate(() => document.querySelectorAll('.marxy-lk-fit-side')[0].querySelectorAll('.marxy-article > p').length <= 4), 'a passage of a few paragraphs');

    await page.keyboard.press('1');
    assert.equal(await fitStep(page), 'Comparison 2 of 3');
    await page.keyboard.press('Backspace');
    assert.equal(await fitStep(page), 'Comparison 1 of 3', 'Backspace steps back');

    const qs = new Set();
    let presses = 0;
    while (!(await fitDone(page)) && presses < 40) {
      qs.add(await page.evaluate(() => document.querySelector('.marxy-lk-fit-q').textContent));
      await page.keyboard.press(presses % 2 ? '2' : '1');
      presses++;
      if (presses === 10) assert.equal(await stateJson(page), before, 'nothing changes during the test');
    }
    assert.ok(await fitDone(page), 'the summary is reached by keys alone');
    assert.equal(presses, 21, 'three comparisons in each of six rounds, and a knockout of four faces');
    assert.equal(qs.size, 7, 'seven rounds');
    assert.equal(await stateJson(page), before, 'nothing has changed at the summary');
    const sum = await page.evaluate(() => ({
      text: document.querySelector('.marxy-lk-fit-summary').textContent,
      rows: [...document.querySelectorAll('.marxy-lk-fit-values dt')].map((d) => d.textContent),
    }));
    assert.deepEqual(sum.rows, ['Size', 'Leading', 'Measure', 'Weight', 'Contrast', 'Page', 'Face']);
    assert.match(sum.text, /Comfort and reading speed are related but not the same thing/);

    await page.fill('.marxy-lk-fit-input', 'Easy');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('.marxy-lk-fit'));
    const kept = JSON.parse(await stateJson(page));
    const mine = kept.mine.find((m) => m.name === 'Easy');
    assert.ok(mine, 'a look of the reader\'s own');
    assert.equal(kept.id, mine.id, 'and it is in use');
    assert.equal(JSON.stringify(kept.tweaks.paper ?? {}), JSON.stringify(JSON.parse(before).tweaks.paper ?? {}), 'the look tested keeps its own changes');
    await pageIn(page, mine.id);
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-lk-sheet')), null, 'kept, the sheet is gone');
  });
});

test('Esc in the middle of Fit leaves everything as it was', async () => {
  await withFrame({ files: FILES, open: ['/r/plans/plan.md'] }, async (page) => {
    const before = await stateJson(page);
    await openSheet(page, 'Fit');
    await page.waitForSelector('.marxy-lk-fit');
    for (const k of ['1', '2', 'Space', '1', '2']) await page.keyboard.press(k);
    assert.notEqual(await page.evaluate(() => document.querySelector('.marxy-lk-fit-q').textContent), 'Which size is easier to read?', 'Space ended the first round');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.marxy-lk-fit'));
    assert.ok(await page.evaluate(() => document.querySelector('[data-marxy-side-panel="look"]') !== null), 'Look is still open');
    assert.equal(await stateJson(page), before);
  });
});

test('Fit\'s Page round keeps the look\'s own hue: Console with no difference chosen stays green', async () => {
  await withFrame({ files: { ...FILES, '/look.toml': 'on = true\nlook = "console"\nmode = "day"\n' }, open: ['/r/plans/plan.md'] }, async (page) => {
    await openSheet(page, 'Fit');
    await page.waitForSelector('.marxy-lk-fit .marxy-lk-fit-side .marxy-article p');
    for (let i = 0; i < 7 && !(await fitDone(page)); i++) await page.keyboard.press('Space');
    assert.ok(await fitDone(page));
    await page.fill('.marxy-lk-fit-input', 'Green');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('.marxy-lk-fit'));
    const mine = JSON.parse(await stateJson(page)).mine.find((m) => m.name === 'Green');
    assert.ok(Math.abs(mine.day.h - 155) <= 1, `the page keeps Console's green (hue ${mine.day.h})`);
  });
});

test('Fit on a page a rule gives keeps the result on that page: the rule takes the new look, the window keeps its own', async () => {
  await withFrame({ files: { ...FILES, '/r/reading/on-margins.md': PLAN }, open: ['/r/reading/on-margins.md'] }, async (page) => {
    await openSheet(page, 'Fit');
    await page.waitForSelector('.marxy-lk-fit .marxy-lk-fit-side .marxy-article p');
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-lk-fit-side .marxy-lk-leaf').getAttribute('data-marxy-look')), 'book', 'Fit tunes the look its page wears');
    for (let i = 0; i < 7 && !(await fitDone(page)); i++) await page.keyboard.press('Space');
    await page.fill('.marxy-lk-fit-input', 'By lamp');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('.marxy-lk-fit'));
    const s = JSON.parse(await stateJson(page));
    assert.equal(s.id, 'paper');
    assert.deepEqual(s.userRules.find((r) => r.id === 'reading').set, { look: 'mine-by-lamp' });
    await pageIn(page, 'mine-by-lamp');
  });
});
