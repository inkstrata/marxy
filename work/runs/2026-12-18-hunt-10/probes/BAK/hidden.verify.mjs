export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/bak/.secret', 'x');
  await plantText(page, '/demo/bak/a.txt', 'a');
  const st = (l) => page.evaluate((l) => `${l}: pressed=${document.querySelector('.marxy-ex-tools button[aria-pressed]')?.getAttribute('aria-pressed')} text=${document.querySelector('.marxy-ex-body')?.textContent.includes('.secret')}`, l).then(console.log);
  await open(page, 'marxy:files:/demo/bak', 1500);
  await page.keyboard.press('.'); await page.waitForTimeout(500);
  await st('after .');
  // variant: switch tab via the API and return to the same address (tab click path), no Back
  await page.evaluate(() => window.marxy.handle.open('/demo/bak/a.txt')); await page.waitForTimeout(1000);
  await page.evaluate(() => window.marxy.handle.open('marxy:files:/demo/bak')); await page.waitForTimeout(1500);
  await st('after other tab and return');
  await page.keyboard.press('.'); await page.waitForTimeout(500);
  await st('pressed again');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  await page.keyboard.press('Alt+ArrowLeft'); await page.waitForTimeout(1500);
  await st('after Back');
};
