import { test as nodeTest, after } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
import { idle } from './support/kit.mjs';
after(() => closeHarness());
const PLAN = '# Plan\n\nThe first paragraph of the plan.\n\n- one\n- two\n\n## Scope\n\nWhat is in scope.\n';
const send = (page, sel, init) => page.evaluate(([sel, init]) => { const el = document.querySelector(sel); const ev = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init }); el.dispatchEvent(ev); return ev.defaultPrevented; }, [sel, init]);
const T = (name, fn) => nodeTest(name, { skip, timeout: 120000 }, fn);
T('IME-01 margin: Escape in composition, then does the draft survive a reopen?', async () => {
  await withFrame({ files: { '/r/plan.md': PLAN }, open: ['/r/plan.md'] }, async (page) => {
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await page.keyboard.press('g'); await page.keyboard.press('g');
    for (let i = 0; i < 6; i++) await page.keyboard.press('j');
    await page.keyboard.press('n');
    await page.waitForSelector('.marxy-mnote-field');
    await page.keyboard.type('long draft being written');
    await send(page, '.marxy-mnote-field', { key: 'Escape', isComposing: true });
    await idle(page);
    console.log('IME-01 field after composing Escape:', await page.evaluate(() => !!document.querySelector('.marxy-mnote-field')));
    await page.keyboard.press('n'); await idle(page);
    console.log('IME-01 reopened value:', JSON.stringify(await page.evaluate(() => document.querySelector('.marxy-mnote-field')?.value ?? null)));
    await page.evaluate(() => document.querySelector('.marxy-mnote-field')?.focus());
    await page.keyboard.type('second');
    await send(page, '.marxy-mnote-field', { key: 'Escape', keyCode: 229 });
    await idle(page);
    console.log('IME-01 keyCode229 Escape: field present', await page.evaluate(() => !!document.querySelector('.marxy-mnote-field')));
  });
});
T('IME-02 transform: keyCode 229 Enter (WebKit shape) and Escape', async () => {
  await withFrame({ files: { '/r/plan.md': PLAN }, open: ['/r/plan.md'] }, async (page, { mod }) => {
    await page.keyboard.press(mod + '+Slash');
    await page.waitForSelector('#marxy-palette[open] .marxy-palette-row');
    await page.locator('#marxy-palette .marxy-palette-query').fill('>Transform: Sort lines');
    await page.locator('#marxy-palette .marxy-palette-title').filter({ hasText: /^Transform: Sort lines$/ }).click();
    await page.waitForSelector('#marxy-transform[open]');
    await page.click('#marxy-transform-more');
    await page.focus('#marxy-transform-filter');
    await page.keyboard.type('upp');
    const steps = () => page.evaluate(() => [...document.querySelectorAll('.marxy-transform-steps li')].map((l) => l.textContent));
    console.log('IME-02 before', await steps());
    await send(page, '#marxy-transform-filter', { key: 'Enter', keyCode: 229 });
    await new Promise((r) => setTimeout(r, 300));
    console.log('IME-02 after keyCode229 Enter', await steps());
    await page.click('#marxy-transform-more');
    await page.focus('#marxy-transform-filter');
    await send(page, '#marxy-transform-filter', { key: 'Escape', isComposing: true });
    await send(page, '#marxy-transform', { key: 'Escape', isComposing: true });
    await new Promise((r) => setTimeout(r, 300));
    console.log('IME-02 sheet open after 2 composing Escapes:', await page.evaluate(() => !!document.getElementById('marxy-transform')?.open));
  });
});
T('IME-04 hex go-to', async () => {
  const bytes = Buffer.alloc(4096); for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  await withFrame({ files: { '/r/data.bin': bytes }, open: ['/r/data.bin'] }, async (page) => {
    await page.waitForSelector('.marxy-hexbar-input');
    await page.focus('.marxy-hexbar-input');
    await page.keyboard.type('0x');
    await send(page, '.marxy-hexbar-input', { key: 'Enter', isComposing: true });
    await new Promise((r) => setTimeout(r, 300));
    console.log('IME-04 hex: notice after composing Enter:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[role=status],.marxy-notice,[class*=notice]')].map((n) => n.textContent).slice(0, 3))));
    console.log('IME-04 hex: focus left input:', await page.evaluate(() => document.activeElement?.className));
  });
});
