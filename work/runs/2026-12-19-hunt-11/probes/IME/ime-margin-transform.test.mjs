import { test as nodeTest, after } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
import { idle } from './support/kit.mjs';
after(() => closeHarness());
const PLAN = '# Plan\n\nThe first paragraph of the plan.\n\n- one\n- two\n\n## Scope\n\nWhat is in scope.\n';
const send = (page, sel, init) => page.evaluate(([sel, init]) => { const el = document.querySelector(sel); const ev = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init }); el.dispatchEvent(ev); return ev.defaultPrevented; }, [sel, init]);
nodeTest('margin note', { skip, timeout: 120000 }, async () => {
  await withFrame({ files: { '/r/plan.md': PLAN }, open: ['/r/plan.md'], viewport: { width: 1600, height: 900 } }, async (page) => {
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await page.keyboard.press('g'); await page.keyboard.press('g');
    for (let i = 0; i < 6; i++) { const t = await page.evaluate(() => document.querySelector('.marxy-l-cur, [data-marxy-cur]')?.textContent); await page.keyboard.press('j'); }
    await page.keyboard.press('n');
    await page.waitForSelector('.marxy-mnote-field');
    await page.keyboard.type('half typed note');
    console.log('before', await page.evaluate(() => document.querySelector('.marxy-mnote-field')?.value));
    await send(page, '.marxy-mnote-field', { key: 'Escape', isComposing: true });
    await idle(page);
    console.log('after IME-cancel Escape: field present =', await page.evaluate(() => !!document.querySelector('.marxy-mnote-field')), 'note boxes:', await page.evaluate(() => [...document.querySelectorAll('.marxy-mnote')].map((n) => n.textContent)));
  });
});
nodeTest('transform sheet', { skip, timeout: 120000 }, async () => {
  await withFrame({ files: { '/r/plan.md': PLAN }, open: ['/r/plan.md'] }, async (page, { mod }) => {
    await page.keyboard.press(mod + '+Slash');
    await page.waitForSelector('#marxy-palette[open] .marxy-palette-row');
    await page.locator('#marxy-palette .marxy-palette-query').fill('>Transform: Sort lines');
    const rows = await page.evaluate(() => [...document.querySelectorAll('#marxy-palette .marxy-palette-title')].map((r) => r.textContent).slice(0, 5));
    console.log('rows', rows);
    await page.locator('#marxy-palette .marxy-palette-title').filter({ hasText: /^Transform: Sort lines$/ }).click();
    await page.waitForSelector('#marxy-transform[open]');
    console.log('steps', await page.evaluate(() => [...document.querySelectorAll('.marxy-transform-steps li')].map((l) => l.textContent)));
    await page.click('#marxy-transform-more');
    await page.waitForSelector('#marxy-transform-filter');
    await page.focus('#marxy-transform-filter');
    await page.keyboard.type('upp');
    console.log('options', await page.evaluate(() => [...document.querySelectorAll('.marxy-transform-option')].map((l) => l.textContent)));
    await send(page, '#marxy-transform-filter', { key: 'Enter', isComposing: true });
    await new Promise((r) => setTimeout(r, 300));
    console.log('after IME Enter in picker: steps', await page.evaluate(() => [...document.querySelectorAll('.marxy-transform-steps li')].map((l) => l.textContent)));
    await page.click('#marxy-transform-more');
    await page.focus('#marxy-transform-filter');
    await page.keyboard.type('up');
    await send(page, '#marxy-transform-filter', { key: 'Escape', isComposing: true });
    await new Promise((r) => setTimeout(r, 300));
    console.log('after IME Esc in picker: sheet open', await page.evaluate(() => document.getElementById('marxy-transform').open), 'picker present', await page.evaluate(() => !!document.querySelector('#marxy-transform-filter')));
    await page.keyboard.press('Escape');
    console.log('Escape plain...');
  });
});
