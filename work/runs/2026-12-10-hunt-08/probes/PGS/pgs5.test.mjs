import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { pathsShown, rowOf, skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md';
const FILES = { [A]: '# A\n\nOne.\nOne more.\n\nTwo.\n' };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
test('P10 listeners after tab close', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 2, l1: 4, key: 'One.', text: 'n1' }]), A);
    await p.evaluate(() => window.__marxyHandle.open('marxy:reply:/r/a.md', { target: 'other' }));
    await p.waitForSelector('[data-marxy-app-page="reply"] .marxy-piece');
    await p.evaluate(() => window.__marxyHandle.open('marxy:tray', { target: 'other' }));
    await p.waitForSelector('[data-marxy-app-page="tray"]');
    console.log('row', await rowOf(p), await pathsShown(p));
    await p.evaluate(() => { window.__tcol = document.querySelector('[data-marxy-app-page="tray"] .marxy-apppage-column'); });
    // close the focused (tray) tab with Alt+W
    await p.keyboard.press('Alt+w'); await p.waitForTimeout(400);
    console.log('after close', await rowOf(p), await pathsShown(p));
    await p.evaluate(async () => (await import('/src/tray/tray.ts')).collect({ path: '/r/a.md', first: 3, last: 3, text: 'x', note: '' }));
    await p.waitForTimeout(300);
    console.log('tray column redrawn after close:', await p.evaluate(() => window.__tcol.querySelectorAll('.marxy-piece').length));
    // reopen tray: state
    await p.evaluate(() => window.__marxyHandle.open('marxy:tray'));
    await p.waitForTimeout(400);
    console.log('reopen', await rowOf(p), await pathsShown(p), await p.evaluate(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece').length));
  });
});
