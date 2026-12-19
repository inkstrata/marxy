// The column page (`marxy:files`, `marxy:files:<folder>`): This computer, a column per folder, the keys, the facts, the
// crumbs and a folder of 100,000 names. Playwright WebKit over the memory shell and its made-up computers.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { pathsShown, showPanel, skip, withFrame } from './support/frame.mjs';
import { elapsed, modKey } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const ICON = readFileSync(join(fileURLToPath(new URL('../../../', import.meta.url)), 'fixtures', 'demo', 'images', 'tidemark-icon.png'));
const pictures = Object.fromEntries(['one', 'two', 'three'].flatMap((n) => [[`/Users/ada/Elsewhere/${n}.png`, ICON]]));
const many = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`/Users/ada/Many/f${String(i).padStart(3, '0')}.txt`, 'x']));
const files = {
  '/Users/ada/Documents/notes.md': '# Notes\n\nSome words.\n',
  '/Users/ada/Documents/a.txt': 'plain\n',
  '/Users/ada/Documents/.secret': 'hidden\n',
  '/Users/ada/Private/a.md': '# Private\n',
  [`/Users/ada/Wide/${'w'.repeat(70)}.md`]: '# Wide\n',
  '/Users/ada/Wide/b.md': '# B\n',
  ...pictures,
  ...many,
};
const DOCS = '/Users/ada/Documents';

const col = (dir) => `[data-marxy-ex-col="${dir}"]`;
const ready = (p, dir) => p.waitForSelector(`${col(dir)}[data-marxy-ex-state="ready"] [role="option"]`);
const names = (p, dir) => p.evaluate((d) => [...document.querySelectorAll(`[data-marxy-ex-col="${d}"] [role="option"] .marxy-l-nm`)].map((e) => e.textContent), dir);
const cursor = (p, dir) => p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent ?? null, dir);
const focused = (p) => p.evaluate(() => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') ?? null);
const colsDrawn = (p) => p.evaluate(() => [...document.querySelectorAll('[data-marxy-ex-col]')].map((e) => e.getAttribute('data-marxy-ex-col')));
const opened = (p, address) => p.evaluate((a) => window.__marxyHandle.open(a), address);

/** Boots on a macOS laptop, opens the column page at `address`, and waits for the last column to list. */
async function at(p, address, last) {
  await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
  await opened(p, address);
  await p.waitForSelector('[data-marxy-app-page="files"]');
  if (last !== null) {
    await ready(p, last);
    await p.focus(`${col(last)} .marxy-ex-body`);
  }
}
const withColumns = (fn, opts = {}) => withFrame({ files, open: [`${DOCS}/a.txt`], ...opts }, fn);

test('a link inside a place leading out is served', async () => {
  await withColumns(async (p) => {
    console.log('roots', await p.evaluate(() => window.__marxyHandle.index.roots()));
    await p.evaluate((png) => {
      const s = window.__marxyHandle.shell;
      s.plant('/Users/ada/Documents/out/one.png', new Uint8Array(png));
      s.plant('/Users/ada/Documents/out/two.png', new Uint8Array(png));
    }, [...ICON]);
    await at(p, 'marxy:files:/Users/ada/Documents/out', null);
    await new Promise((r) => setTimeout(r, 2500));
    console.log('allowAssetScope', JSON.stringify(await p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'allowAssetScope').map((c) => c.args))));
    console.log('cols', JSON.stringify(await colsDrawn(p)));
  });
});
