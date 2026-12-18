import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { skip, withFrame } from './support/frame.mjs';
import { modKey } from './support/kit.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
const files = { '/Users/ada/A/a.txt': 'a', '/Users/ada/B/b.txt': 'b', '/Users/ada/C/c.txt': 'c' };
const cols = (p) => p.evaluate(() => window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path).filter((x) => x.startsWith('marxy:files')));
test('one column tab', async () => {
  await withFrame({ files, open: ['/Users/ada/A/a.txt'] }, async (p) => {
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await p.evaluate(() => window.__marxyHandle.open('marxy:files:/Users/ada/A'));
    await p.waitForTimeout(400);
    await p.evaluate(() => window.__marxyHandle.open('marxy:files:/Users/ada/B'));
    await p.waitForTimeout(400);
    console.log('TWO-OPEN', JSON.stringify(await cols(p)));
    // split: open b.txt beside, then Show in columns from it
    await p.evaluate(() => window.__marxyHandle.open('/Users/ada/C/c.txt', { beside: true }));
    await p.waitForTimeout(600);
    console.log('PANES', await p.evaluate(() => window.__marxyHandle.panes().panes.map((x) => x.path())));
    await p.keyboard.press(`${await modKey(p)}+Shift+O`);
    await p.waitForTimeout(800);
    console.log('PANES2', await p.evaluate(() => window.__marxyHandle.panes().panes.map((x) => x.path())));
    console.log('ALLTABS', await p.evaluate(() => JSON.stringify(window.__marxyHandle.panes().panes.map((x) => window.__marxyHandle.frame().tabs.model.tabs.length))));
  });
});
