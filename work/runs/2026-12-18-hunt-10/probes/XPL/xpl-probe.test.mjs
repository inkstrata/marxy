import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { skip, withFrame } from './support/frame.mjs';
import { modKey } from './support/kit.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
const R = '/Users/ada/H';
const files = {
  [`${R}/.env`]: 'SECRET=1\n',
  [`${R}/a.txt`]: 'a\n',
  [`${R}/a2/x.txt`]: 'x', [`${R}/a10/x.txt`]: 'x', [`${R}/A1/x.txt`]: 'x', [`${R}/b/x.txt`]: 'x',
  [`${R}/f2.txt`]: 'x', [`${R}/f10.txt`]: 'x', [`${R}/F1.txt`]: 'x', [`${R}/empty.txt`]: '',
  [`${R}/big.txt`]: 'x'.repeat(2000),
};
const names = (p, d) => p.evaluate((d) => [...document.querySelectorAll(`[data-marxy-ex-col="${d}"] [role="option"] .marxy-l-nm, [data-marxy-ex-col="${d}"] [role="row"] .marxy-l-nm`)].map((e) => e.textContent), d);
const cursor = (p, d) => p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent ?? null, d);
test('hidden pick', async () => {
  await withFrame({ files, open: [`${R}/a.txt`] }, async (p) => {
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await p.evaluate(() => window.__marxyHandle.open('/Users/ada/H/.env'));
    await p.waitForTimeout(500);
    await p.keyboard.press(`${await modKey(p)}+Shift+O`);
    await p.waitForSelector(`[data-marxy-ex-col="${R}"][data-marxy-ex-state="ready"] [role="option"]`);
    await p.waitForTimeout(500);
    console.log('PICK-HIDDEN names', JSON.stringify(await names(p, R)), 'cursor', await cursor(p, R));
    const tabs = await p.evaluate(() => window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path));
    console.log('tabs', JSON.stringify(tabs));
  });
});
test('order and table', async () => {
  await withFrame({ files, open: [`${R}/a.txt`] }, async (p) => {
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await p.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:${R}`);
    await p.waitForSelector(`[data-marxy-ex-col="${R}"][data-marxy-ex-state="ready"] [role="option"]`);
    console.log('ORDER', JSON.stringify(await names(p, R)));
    await p.focus(`[data-marxy-ex-col="${R}"] .marxy-ex-body`);
    await p.keyboard.press('v');
    await p.waitForSelector('.marxy-ex-tcol [role="row"].marxy-ex-trow');
    for (const h of ['size', 'size', 'changed', 'kind']) {
      await p.click(`.marxy-ex-th-${h}`);
      await p.waitForTimeout(150);
      const rows = await p.evaluate(() => [...document.querySelectorAll('.marxy-ex-tcol [role="row"].marxy-ex-trow')].map((r) => [...r.querySelectorAll('.marxy-l-nm,.marxy-ex-tc')].map((c) => c.textContent).join('|')));
      console.log('SORT', h, JSON.stringify(rows));
    }
  });
});
