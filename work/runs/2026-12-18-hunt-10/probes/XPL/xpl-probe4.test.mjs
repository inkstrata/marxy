import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
const D = 'C:/Users/ada/Docs';
const files = { [`${D}/Readme.md`]: 'x', [`${D}/other.md`]: 'y' };
test('case pick', async () => {
  await withFrame({ files, open: [`${D}/other.md`] }, async (p) => {
    const win = Object.values(computers).find((c) => c.volumes?.some((v) => /^[A-Z]:/.test(v.path)));
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), win);
    await p.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:c:\\Users\\ada\\Docs#pick=${encodeURIComponent('README.md')}`);
    await p.waitForTimeout(1500); console.log('COLS', await p.evaluate(() => [...document.querySelectorAll('[data-marxy-ex-col]')].map((c) => c.dataset.marxyExCol + ':' + c.dataset.marxyExState)));
    await p.waitForTimeout(500);
    console.log('CASEPICK cursor', await p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent ?? null, D));
  });
});
