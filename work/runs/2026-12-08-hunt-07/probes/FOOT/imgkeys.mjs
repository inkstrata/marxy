export default async ({ boot }) => {
  const page = await boot('images/tide-chart.png');
  await page.waitForTimeout(800);
  const pos = () => page.evaluate(() => ({ pos: document.querySelector('.marxy-imgbar-pos')?.textContent, active: document.activeElement?.tagName + ':' + document.activeElement?.className, scroll: document.querySelector('.marxy-foot')?.scrollLeft }));
  console.log(JSON.stringify(await pos()));
  const items = await page.$$('.marxy-foot-item'); await items[4].click(); await page.waitForTimeout(700);
  console.log('click', JSON.stringify(await pos()));
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700);
  console.log('right', JSON.stringify(await pos()));
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); 
  console.log('tabs', JSON.stringify(await pos()));
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700);
  console.log('right on foot item?', JSON.stringify(await pos()));
};
