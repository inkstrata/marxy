export default async ({ boot, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const st = (l) => page.evaluate((l) => `${l}: crumbs=${document.querySelector('.marxy-ex-crumbs')?.textContent} cols=${document.querySelectorAll('.marxy-ex-col').length} title=${document.title} tabs=${[...document.querySelectorAll('[role=tab]')].map(t=>t.textContent.trim()).join('|')}`, l).then(console.log);
  await open(page, 'marxy:files:/demo', 1500);
  for (const k of ['ArrowDown','ArrowDown','ArrowDown','ArrowRight','ArrowRight']) { await page.keyboard.press(k); await page.waitForTimeout(250); }
  await st('deeper');
  // real tab click: click the first tab (the note), then the columns tab
  const tabs = page.locator('[role=tab]');
  console.log('tab count', await tabs.count());
  await tabs.first().click(); await page.waitForTimeout(1000);
  await st('on first tab');
  await tabs.last().click(); await page.waitForTimeout(1500);
  await st('columns tab clicked');
  // table variant for XPL-03 comparison: Back after going into folder
};
