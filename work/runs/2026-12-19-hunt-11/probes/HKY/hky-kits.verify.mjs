import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';
const rail = (p) => p.evaluate(() => [...document.querySelectorAll('.marxy-rail > .marxy-l-rb')].map((e) => e.dataset.marxyLeft).join(' '));
nodeTest('kits repeat', { skip, timeout: 120000 }, async () => {
  await withFrame({ files: { '/r/a.md': '# a\n' }, open: ['/r/a.md'] }, async (page) => {
    await page.click('.marxy-rail .marxy-l-rb[data-marxy-left="places"]', { button: 'right' });
    await page.locator('[role="menu"]').getByText('Arrange the rail…').click();
    await page.waitForSelector('.marxy-kits:focus');
    for (let i = 0; i < 3; i++) await page.keyboard.press('j');
    console.log('rail0', await rail(page));
    const send = (repeat) => page.evaluate((repeat) => document.querySelector('.marxy-kits').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat, bubbles: true, cancelable: true })), repeat);
    await send(false); console.log('after press', await rail(page));
    await send(true); console.log('after repeat 1', await rail(page));
    await send(true); await send(true); console.log('after repeat 3', await rail(page));
  });
});
