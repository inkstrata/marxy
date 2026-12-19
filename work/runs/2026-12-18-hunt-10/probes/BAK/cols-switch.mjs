export default async ({ boot, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const st = (l) => page.evaluate((l) => `${l}: crumbs=${document.querySelector('.marxy-ex-crumbs')?.textContent} cols=${document.querySelectorAll('.marxy-ex-col').length} title=${document.title}`, l).then(console.log);
  await open(page, 'marxy:files:/demo', 1500);
  await st('opened');
  for (const k of ['ArrowDown','ArrowDown','ArrowDown','ArrowRight','ArrowRight']) { await page.keyboard.press(k); await page.waitForTimeout(250); }
  await st('deeper');
  await page.evaluate(() => window.marxy.handle.open('/demo/plans/pg16-upgrade-plan.md'));
  await page.waitForTimeout(1000);
  await st('on file tab');
  await page.evaluate(() => window.marxy.handle.open('marxy:files:/demo'));
  await page.waitForTimeout(1500);
  await st('back on columns tab (same address)');
  await page.keyboard.press('Control+\\');
  await page.waitForTimeout(1200);
  await st('after split key');
};
