export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/wrap2.md', '# Head\n\nfirst para ends here\n\nsecond para starts\n\n> quote end\n\nlast one\n');
  await open(page, '/demo/wrap2.md'); await page.waitForTimeout(800);
  console.log('article html', await page.evaluate(() => document.querySelector('article')?.innerHTML.slice(0, 400)));
  async function find(q) {
    await page.keyboard.press('Control+f'); await page.waitForTimeout(200);
    await page.keyboard.press('Control+a'); await page.keyboard.type(q); await page.waitForTimeout(600);
    const t = await page.evaluate(() => (document.querySelector('[role="search"]')?.innerText || 'no bar').replace(/\s+/g, ' '));
    console.log(JSON.stringify(q), '=>', t);
    await page.keyboard.press('Escape');
  }
  for (const q of ['here second', 'Head first', 'end last', 'starts quote', 'ends here', 'end of']) await find(q);
};
