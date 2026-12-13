export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const md = '# Notes\n\nA\n\n# Notes\n\nB\n\n# Notes 2\n\nC\n\n# End\n';
  await plantText(page, '/demo/dup.md', md);
  await open(page, '/demo/dup.md');
  await page.waitForTimeout(800);
  const t = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]);
  console.log('ids', JSON.stringify(await t(page.evaluate(() => [...document.querySelectorAll('#doc h1')].map((h) => h.id)))));
  // try to open the outline panel
  console.log('rows-before', JSON.stringify(await t(page.evaluate(() => [...document.querySelectorAll('[data-marxy-left-row]')].map((e) => e.getAttribute('data-marxy-left-row'))))));
  await page.keyboard.press('Tab');
  await page.waitForTimeout(500);
  console.log('rows-after', JSON.stringify(await t(page.evaluate(() => [...document.querySelectorAll('[data-marxy-left-row]')].map((e) => e.getAttribute('data-marxy-left-row') + '|' + e.textContent.slice(0,20))))));
};
