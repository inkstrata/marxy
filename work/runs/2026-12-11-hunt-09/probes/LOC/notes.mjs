export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantBytes(page, '/demo/n.md', Buffer.from('# T\n\n😀😀 see `nope/missing.md` here\n', 'utf8'));
  await open(page, '/demo/n.md');
  await page.keyboard.press('Control+3'); await page.waitForTimeout(1800);
  console.log(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.marxy-source-mark')].map((n) => n.className + ' :: ' + n.title))));
  console.log(JSON.stringify(await page.evaluate(() => document.querySelector('.marxy-source-notes')?.textContent + ' / ' + document.querySelector('.marxy-source-notes')?.title)));
};
