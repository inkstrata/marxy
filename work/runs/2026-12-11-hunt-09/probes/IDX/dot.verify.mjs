// verifier G: IDX-07 - fixtures/demo/plans/.versions/*.md holds the phrase "Upgrade the primary in place"; the live file does not.
export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const res = {};
  const phrase = 'Upgrade the primary in place';
  await page.keyboard.press('Control+k');
  await page.keyboard.type('#' + phrase);
  await page.waitForTimeout(3500);
  res.line = await page.evaluate(() => document.body.innerText.split('\n').filter((l) => /\.versions|match|primary in place|skipped/i.test(l)).slice(0, 8).join(' | '));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.keyboard.press('Control+Shift+F');
  await page.waitForTimeout(500);
  await page.keyboard.type(phrase);
  await page.waitForTimeout(500);
  // widen the scope: the panel's "In" select defaults to this file
  res.scopeBefore = await page.evaluate(() => (document.querySelector('.marxy-drawer')?.innerText ?? 'NO DRAWER').slice(0, 300));
  console.log(JSON.stringify(res, null, 1));
};
