export default async ({ boot, open, shot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await open(page, '/demo/logs/build-2026-10-14.log');
  await page.waitForTimeout(800);
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  for (const k of ['k','k','k']) await page.keyboard.press(k);
  const info = () => page.evaluate(() => ({ xray: document.querySelectorAll('.marxy-xray').length, text: document.querySelector('.marxy-article')?.innerText.length, notices: [...document.querySelectorAll('.marxy-notice-text')].map(e=>e.textContent) }));
  console.log('before', JSON.stringify(await info()));
  await shot(page, 'log-before');
  await page.keyboard.press('x'); await page.waitForTimeout(600);
  console.log('after x', JSON.stringify(await info()));
  await shot(page, 'log-after-x');
};
