import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { skip, withFrame } from './support/frame.mjs';
import { modKey } from './support/kit.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
const T = '/Users/ada/T';
const files = { [`${T}/.env`]: 'S=1', [`${T}/a.txt`]: 'a', [`${T}/b.txt`]: 'bb', [`${T}/sub/inner.txt`]: 'inside\n', [`${T}/sub/z.txt`]: 'zz' };
const cur = (p) => p.evaluate(() => ({ here: document.querySelector('.marxy-ex-here')?.textContent, table: !!document.querySelector('.marxy-ex-tabular'), cur: [...document.querySelectorAll('.marxy-ex-active .marxy-l-cur .marxy-l-nm, .marxy-ex-tcol .marxy-l-cur .marxy-l-nm')].map((e) => e.textContent).pop() ?? null, tab: window.__marxyHandle.panes().focused.path() }));
async function setup(p) { await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop); }
async function showCols(p, file) {
  await p.evaluate((f) => window.__marxyHandle.open(f), file);
  await p.waitForTimeout(500);
  await p.keyboard.press(`${await modKey(p)}+Shift+O`);
  await p.waitForSelector(`[data-marxy-ex-col="${T}"][data-marxy-ex-state="ready"] [role="option"]`);
  await p.waitForTimeout(500);
}
test('01 hidden vs plain pick', async () => {
  await withFrame({ files, open: [`${T}/a.txt`] }, async (p) => {
    await setup(p);
    await showCols(p, `${T}/a.txt`); console.log('V01 plain a.txt', JSON.stringify(await cur(p)));
    await showCols(p, `${T}/.env`); console.log('V01 hidden .env', JSON.stringify(await cur(p)));
  });
});
test('02/03 back', async () => {
  for (const variant of ['top', 'sub']) await withFrame({ files, open: [`${T}/a.txt`] }, async (p) => {
    await setup(p);
    await p.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:${T}`);
    await p.waitForSelector(`[data-marxy-ex-col="${T}"][data-marxy-ex-state="ready"] [role="option"]`);
    await p.focus(`[data-marxy-ex-col="${T}"] .marxy-ex-body`);
    await p.keyboard.press('v');
    await p.waitForSelector('.marxy-ex-tcol [role="row"].marxy-ex-trow');
    let target = `${T}/b.txt`;
    if (variant === 'sub') {
      await p.waitForFunction(() => document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm')?.textContent === 'sub');
      await p.keyboard.press('ArrowRight');
      await p.waitForFunction(() => document.querySelector('.marxy-ex-here')?.textContent === 'sub');
      await p.waitForFunction(() => document.querySelector('.marxy-ex-tcol .marxy-l-cur .marxy-l-nm')?.textContent === 'inner.txt');
      target = `${T}/sub/inner.txt`;
    } else {
      for (let i = 0; i < 5; i++) { await p.keyboard.press('ArrowDown'); if ((await cur(p)).cur === 'a.txt') break; } target = `${T}/a.txt`;
    }
    console.log('V', variant, 'BEFORE', JSON.stringify(await cur(p)));
    await p.keyboard.press('Enter');
    await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, target);
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForTimeout(1000);
    console.log('V', variant, 'AFTER', JSON.stringify(await cur(p)));
  });
});
