import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
const T = '/Users/ada/T';
const files = { [`${T}/a.txt`]: 'a', [`${T}/b.txt`]: 'bb', [`${T}/sub/inner.txt`]: 'inside\n', [`${T}/sub/z.txt`]: 'zz' };
const state = (p) => p.evaluate(() => ({ here: document.querySelector('.marxy-ex-here')?.textContent, table: !!document.querySelector('.marxy-ex-tabular'), cur: document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm, .marxy-ex-active .marxy-l-cur .marxy-l-nm')?.textContent, sort: [...document.querySelectorAll('.marxy-ex-th')].map((b) => b.getAttribute('aria-sort')).join(','), tab: window.__marxyHandle.panes().focused.path() }));
test('back after going into a folder in the table', async () => {
  await withFrame({ files, open: [`${T}/a.txt`] }, async (p) => {
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await p.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:${T}`);
    await p.waitForSelector(`[data-marxy-ex-col="${T}"][data-marxy-ex-state="ready"] [role="option"]`);
    await p.focus(`[data-marxy-ex-col="${T}"] .marxy-ex-body`);
    await p.keyboard.press('v');
    await p.waitForSelector('.marxy-ex-tcol [role="row"].marxy-ex-trow');
    await p.click('.marxy-ex-th-size'); await p.waitForTimeout(150);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowDown');
    await p.waitForFunction(() => document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm')?.textContent === 'b.txt');
    console.log('IN SUB', JSON.stringify(await state(p)));
    await p.keyboard.press('Enter');
    await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${T}/b.txt`);
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForTimeout(1000);
    console.log('AFTER BACK', JSON.stringify(await state(p)));
  });
});
