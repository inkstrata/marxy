export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const src = '# T\n\n## Alpha\n\nalpha text\n\n## Beta\n\nbeta text\n\n## Gamma\n\ngamma text\n\n## Delta\n\ndelta text\n';
  const heads = () => page.evaluate(() => { const b = window.marxy.handle.panes().focused.content.store().snapshot().buffer.bytes; return new TextDecoder().decode(b).split('\n').filter((l) => l.startsWith('## ')).join(' '); });
  for (const gap of [Number(process.env.GAP ?? 20)]) {
    const p = `/demo/o${gap}.md`;
    await plantText(page, p, src);
    await open(page, p, 800);
    await page.evaluate(() => window.marxy.handle.frame().left.show('outline', undefined, true));
    await page.waitForTimeout(600);
    await page.locator('[data-marxy-left-row^="h:"]', { hasText: 'Alpha' }).first().click();
    await page.waitForTimeout(200);
    await page.keyboard.press('Alt+ArrowDown');
    if (gap) await page.waitForTimeout(gap);
    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForTimeout(900);
    console.log(`gap ${gap}ms:`, await heads(), '(wanted: Beta Gamma Alpha Delta)');
  }
};
