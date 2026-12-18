export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/a.md', '# A\n');
  await open(page, '/demo/a.md');
  await page.waitForTimeout(500);
  const tabs = () => page.evaluate(() => [...document.querySelectorAll('.marxy-tabbar .marxy-tab')].map(t => t.getAttribute('aria-selected')));
  console.log('tabs', JSON.stringify(await tabs()));
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Control+Tab');
  await page.waitForTimeout(400);
  console.log('after Ctrl+Tab', JSON.stringify(await tabs()));
  await page.keyboard.press('Control+Shift+p');
  await page.waitForTimeout(600);
  await page.keyboard.type('next tab');
  await page.waitForTimeout(600);
  console.log('line', await page.evaluate(() => [...document.querySelectorAll('dialog[open] *')].filter(e=>e.children.length===0 && /Tab|Ctrl/.test(e.textContent)).map(e=>e.textContent).slice(0,10).join(' | ')));
  await page.keyboard.press('Escape');
};
