// A key that belongs to an IME composition is the input method's: the Escape that cancels a composition and the Enter
// that confirms a candidate do nothing else. Each case sends the composing key both ways a window reports it (Chromium's
// `isComposing`, and WebKit's keyCode 229 on the keydown that ends a composition), checks nothing happened, then
// presses the plain key and checks it still does its work. Synthetic keydowns over the memory shell: no input method is
// driven here.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';
import { idle } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const PLAN = '# Plan\n\nThe first paragraph of the plan.\n\n- one\n- two\n\n## Scope\n\nWhat is in scope.\n';
/** The two shapes of a composing key. */
const COMPOSING = [{ isComposing: true }, { keyCode: 229 }];

/** Sends a keydown to the element `sel` names, as a window does during a composition. */
const send = (page, sel, init) =>
  page.evaluate(
    ([sel, init]) => {
      const ev = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init });
      document.querySelector(sel).dispatchEvent(ev);
    },
    [sel, init],
  );

test('a composing Escape in a margin note keeps the note being written', async () => {
  const FIELD = '.marxy-mnote-field';
  await withFrame({ files: { '/r/plan.md': PLAN }, open: ['/r/plan.md'], viewport: { width: 1600, height: 900 } }, async (page) => {
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await page.keyboard.press('g');
    await page.keyboard.press('g');
    for (let i = 0; i < 6; i++) await page.keyboard.press('j');
    await page.keyboard.press('n');
    await page.waitForSelector(FIELD);
    await page.keyboard.type('a long note being written');
    for (const shape of COMPOSING) {
      await send(page, FIELD, { key: 'Escape', ...shape });
      await idle(page);
      assert.equal(await page.locator(FIELD).count(), 1, `the note stays open after ${JSON.stringify(shape)}`);
      assert.equal(await page.locator(FIELD).inputValue(), 'a long note being written');
    }
    await page.focus(FIELD);
    await page.keyboard.press('Escape');
    await page.waitForSelector(FIELD, { state: 'detached' });
  });
});

test('a composing Enter in the transform sheet adds no step, and a composing Escape keeps the picker', async () => {
  const FILTER = '#marxy-transform-filter';
  const steps = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-transform-steps li')].map((l) => l.textContent));
  await withFrame({ files: { '/r/plan.md': PLAN }, open: ['/r/plan.md'] }, async (page, { mod }) => {
    await page.keyboard.press(`${mod}+Slash`);
    await page.waitForSelector('#marxy-palette[open] .marxy-palette-row');
    await page.locator('#marxy-palette .marxy-palette-query').fill('>Transform: Sort lines');
    await page.locator('#marxy-palette .marxy-palette-title').filter({ hasText: /^Transform: Sort lines$/ }).click();
    await page.waitForSelector('#marxy-transform[open]');
    await page.click('#marxy-transform-more');
    await page.focus(FILTER);
    await page.keyboard.type('upp');
    assert.deepEqual(await steps(page), ['Sort lines']);
    for (const shape of COMPOSING) {
      await send(page, FILTER, { key: 'Enter', ...shape });
      await send(page, FILTER, { key: 'Escape', ...shape });
      await idle(page);
      assert.deepEqual(await steps(page), ['Sort lines'], `no step after ${JSON.stringify(shape)}`);
      assert.equal(await page.locator(FILTER).count(), 1, 'the picker is still open');
    }
    await page.focus(FILTER);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.marxy-transform-steps li').length === 2);
    assert.deepEqual(await steps(page), ['Sort lines', 'UPPERCASE']);
    assert.equal(await page.evaluate(() => document.getElementById('marxy-transform')?.open), true, 'the sheet is still open');
  });
});

test('a composing Enter in the hex go-to box does not go', async () => {
  const INPUT = '.marxy-hexbar-input';
  const told = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent?.startsWith('No byte at')));
  const bytes = Buffer.alloc(4096);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  await withFrame({ files: { '/r/data.bin': bytes }, open: ['/r/data.bin'] }, async (page) => {
    await page.waitForSelector(INPUT);
    await page.focus(INPUT);
    await page.keyboard.type('0x');
    for (const shape of COMPOSING) {
      await send(page, INPUT, { key: 'Enter', ...shape });
      await idle(page);
      assert.equal(await told(page), false, `no go-to after ${JSON.stringify(shape)}`);
    }
    await page.focus(INPUT);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent?.startsWith('No byte at')));
  });
});

test('a composing Enter in Find does not step, and a composing Escape does not close it', async () => {
  const INPUT = '.marxy-find-input';
  const count = (page) => page.evaluate(() => document.querySelector('.marxy-find-count')?.textContent);
  await withFrame({ files: { '/docs/a.md': '# A\n\nfoo one\n\nfoo two\n\nfoo three\n' }, open: ['/docs/a.md'] }, async (page, { mod }) => {
    await page.keyboard.press(`${mod}+f`);
    await page.waitForSelector(INPUT);
    await page.keyboard.type('foo');
    await page.waitForFunction(() => document.querySelector('.marxy-find-count')?.textContent === '1 of 3');
    for (const shape of COMPOSING) {
      await send(page, INPUT, { key: 'Enter', ...shape });
      await send(page, INPUT, { key: 'Escape', ...shape });
      await idle(page);
      assert.equal(await count(page), '1 of 3', `no step after ${JSON.stringify(shape)}`);
      assert.equal(await page.locator(INPUT).count(), 1, 'Find is still open');
    }
    await page.focus(INPUT);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.marxy-find-count')?.textContent === '2 of 3');
    await page.keyboard.press('Escape');
    await page.waitForSelector(INPUT, { state: 'detached' });
  });
});
