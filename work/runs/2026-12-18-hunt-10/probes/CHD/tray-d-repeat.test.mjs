import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const files = { '/docs/a.md': '# A page\n\nSome words.\n\nMore words.\n\nLast words.\n' };
test('held d in the tray page', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await p.evaluate(async () => {
      const { collect } = await import('/src/tray/tray.ts');
      for (let n = 1; n <= 5; n++) collect({ path: '/docs/a.md', first: n, last: n, text: `Piece ${n}.`, note: '' });
    });
    await p.evaluate(() => window.__marxyHandle.open('marxy:tray'));
    await p.waitForFunction(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece').length === 5);
    await p.focus('[data-marxy-app-page="tray"] .marxy-piece[data-marxy-piece="1"]');
    const n = () => p.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().length);
    console.log('PROBE pieces before', await n());
    for (let i = 0; i < 3; i++) {
      await p.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', repeat: true, bubbles: true, cancelable: true })));
      await p.waitForTimeout(200);
    }
    console.log('PROBE pieces after 3 auto-repeats of d', await n());
  });
});
