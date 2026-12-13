import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame, rowOf, pathsShown } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md';
const FILES = { [A]: '# A\n\nOne.\n\nTwo.\n\nThree.\n' };
test('P12 tray keys after open', async () => {
  await withFrame({ files: FILES, open: [A] }, async (p) => {
    await p.evaluate(async () => { const t = await import('/src/tray/tray.ts'); for (const [i, x] of ['One.', 'Two.', 'Three.'].entries()) t.collect({ path: '/r/a.md', first: 3 + 2 * i, last: 3 + 2 * i, text: x, note: '' }); });
    await p.keyboard.press('Shift+T'); await p.waitForSelector('[data-marxy-app-page="tray"] .marxy-piece');
    await p.waitForTimeout(300);
    console.log('active', await p.evaluate(() => document.activeElement?.className + '|' + document.activeElement?.tagName));
    await p.keyboard.press('j'); await p.keyboard.press('j'); await p.keyboard.press('d'); await p.waitForTimeout(300);
    console.log('pieces', await p.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((x) => x.text)));
    console.log('active', await p.evaluate(() => document.activeElement?.className + '|' + document.activeElement?.tagName));
  });
});
