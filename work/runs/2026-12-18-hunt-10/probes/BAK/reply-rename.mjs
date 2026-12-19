export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/rn.md', '# T\n\nline one\n\nline two\n');
  await open(page, '/demo/rn.md', 1200);
  await page.mouse.click(500, 260);
  await page.keyboard.press('n');
  await page.waitForTimeout(400);
  await page.keyboard.type('my note');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__st = window.marxy.handle.panes().focused.content.store(); });
  await page.keyboard.press('Shift+Y');
  await page.waitForTimeout(1500);
  const show = (l) => page.evaluate((l) => `${l}: title=${document.title} pieces=${document.querySelectorAll('.marxy-piece').length} lead=${document.querySelector('.marxy-apppage-lead')?.textContent?.slice(0,60)}`, l).then(console.log);
  await show('reply opened');
  await page.evaluate(async () => { const s = window.__st; await s.rename('/demo/rn2.md'); });
  await page.waitForTimeout(1500);
  await show('after rename');
};
