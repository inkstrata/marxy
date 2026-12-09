export default async ({ boot, shot, open }) => {
  const page = await boot('data/gauges.sqlite');
  const info = (l) => page.evaluate((l) => ({ l, active: document.activeElement?.tagName + '.' + document.activeElement?.className + ' ' + (document.activeElement?.getAttribute('data-marxy-foot-item') ?? ''), items: [...document.querySelectorAll('.marxy-foot-item')].map(i=>i.getAttribute('data-marxy-foot-item')+':'+i.getAttribute('aria-selected')+':'+i.tabIndex), title: document.querySelector('.marxy-tbl-title')?.textContent }), l);
  console.log(JSON.stringify(await info('start')));
  const items = await page.$$('.marxy-foot-item');
  await items[1].click();
  await page.waitForTimeout(500);
  console.log(JSON.stringify(await info('after click')));
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);
  console.log(JSON.stringify(await info('after Right')));
  await page.keyboard.press('Tab');
  console.log(JSON.stringify(await info('after Tab')));
};
