export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/bak/.secret', 'x');
  await plantText(page, '/demo/bak/a.txt', 'a');
  await plantText(page, '/demo/bak/b.txt', 'b');
  const st = (l) => page.evaluate((l) => `${l}: pressed=${document.querySelector('.marxy-ex-tools button[aria-pressed]')?.getAttribute('aria-pressed')} rows=${[...document.querySelectorAll('.marxy-ex-body [data-marxy-key], .marxy-ex-body .marxy-ex-row')].map(e=>e.textContent.trim().slice(0,12)).join(',')} tab=${document.title}`, l).then(console.log);
  await open(page, 'marxy:files:/demo/bak', 1500);
  await st('opened');
  await page.keyboard.press('.');
  await page.waitForTimeout(500);
  await st('after .');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  await st('file open');
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(1500);
  await st('Back');
};
