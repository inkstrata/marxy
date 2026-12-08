import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const FILES = { '/r/notes.md': '# Notes\n\nThe notes file.\n\n## Scope\n\nWhat is in scope.\n' };
const pressed = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-rail .marxy-l-rb[aria-pressed="true"]')].map((b) => b.dataset.marxyLeft).join(','));
test('held Alt+2', async () => {
  await withFrame({ files: FILES, open: ['/r/notes.md'] }, async (page) => {
    await page.keyboard.down('Alt');
    const seen = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.down('Digit2');
      await new Promise((r) => setTimeout(r, 300));
      seen.push(await pressed(page) || '-');
    }
    await page.keyboard.up('Digit2');
    await page.keyboard.up('Alt');
    console.log('HELD', seen.join(' | '));
  });
});
