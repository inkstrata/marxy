import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';
const rail = (p) => p.evaluate(() => [...document.querySelectorAll('.marxy-rail > .marxy-l-rb')].map((e) => e.dataset.marxyLeft).join(' '));
nodeTest('held keys in Kits', { skip, timeout: 120000 }, async () => {
  await withFrame({ files: { '/r/a.md': '# a\n' }, open: ['/r/a.md'] }, async (page) => {
    await page.click('.marxy-rail .marxy-l-rb[data-marxy-left="places"]', { button: 'right' });
    await page.locator('[role="menu"]').getByText('Arrange the rail…').click();
    await page.waitForSelector('.marxy-kits:focus');
    console.log('rail0', await rail(page));
    const listNow = () => page.evaluate(() => [...document.querySelectorAll('.marxy-kits > *')].map((e) => e.classList.contains('marxy-kits-head') ? `[${e.firstChild.textContent}]` : e.dataset.marxyKit ?? '').filter(Boolean).join(' '));
    console.log(await listNow());
    for (let i = 0; i < 3; i++) { await page.keyboard.press('j'); }
    console.log('cur', await page.evaluate(() => document.querySelector('.marxy-kits [aria-selected="true"], .marxy-kits .marxy-kits-cur')?.dataset.marxyKit));
    for (let i = 0; i < 4; i++) { await page.keyboard.down(' '); await new Promise((r) => setTimeout(r, 300)); }
    await page.keyboard.up(' ');
    console.log('rail after held space', await rail(page));
    await page.keyboard.press(' ');
    console.log('rail after one more space', await rail(page));
  });
});
