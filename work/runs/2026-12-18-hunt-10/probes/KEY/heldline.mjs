export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.waitForTimeout(800);
  const isOpen = () => page.evaluate(() => !!document.querySelector('#marxy-palette[open]') || !!document.querySelector('dialog[open]'));
  await page.keyboard.down('Control'); await page.keyboard.down('Shift');
  const seen = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.down('P'); await page.waitForTimeout(250); seen.push([i, await isOpen()]); }
  await page.keyboard.up('P'); await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  console.log('held Ctrl+Shift+P open per keydown (1st is real, rest repeats):', JSON.stringify(seen));
};
