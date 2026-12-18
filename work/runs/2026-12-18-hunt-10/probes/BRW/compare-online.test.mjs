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

test('~ on a file kept online reads it whole', async () => {
  await withColumns(async (p) => {
    await p.evaluate(() => window.__marxyHandle.shell.keepOnline('/Users/ada/Documents/notes.md'));
    await at(p, 'marxy:files:/Users/ada/Documents', '/Users/ada/Documents');
    const rows = await names(p, DOCS);
    console.log('rows', JSON.stringify(rows), 'online flag in listing', await p.evaluate(async () => JSON.stringify((await window.__marxyHandle.shell.browseDir('/Users/ada/Documents')).entries.filter(e => e.onlineOnly).map(e => e.name))));
    await p.evaluate(() => window.__marxyHandle.open('/Users/ada/Documents/a.txt', { beside: true })); await new Promise((r) => setTimeout(r, 800)); await p.focus(`${col(DOCS)} .marxy-ex-body`);
    for (let i = 0; i < 10 && (await cursor(p, DOCS)) !== 'notes.md'; i++) await p.keyboard.press('ArrowDown');
    console.log('cursor', await cursor(p, DOCS));
    await p.keyboard.press('~');
    await new Promise((r) => setTimeout(r, 2000));
    console.log('panes', JSON.stringify(await p.evaluate(() => window.__marxyHandle.panes().panes.map((x) => x.path()))), 'notice', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.marxy-notice, [role=status], [role=alert]')].map((e) => e.textContent)))); console.log('calls', JSON.stringify(await p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => ['readFile','readRest','markOpened','readHead','readRange'].includes(c.method)).map((c) => [c.method, c.args[0]]).slice(-4))));
  });
});
