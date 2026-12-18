export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/big.md', '## Section 0\n\nhello\n\n## Section 1\n\nworld\n');
  await page.evaluate(() => window.marxy.handle.open('/demo/big.md'));
  await page.waitForTimeout(1000);
  console.log(await page.evaluate(() => [window.marxy.handle.currentPath(), document.querySelector('article')?.outerHTML.slice(0,500), JSON.stringify(window.marxy.handle.sourceHarness())]));
};
