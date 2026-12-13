// The same question for the other boxes drawn over a single pane's page: the rail, and an app page (the tray) shown
// over a long document. One wheel gesture over each, the page's scrollTop before and after.
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.setViewportSize({ width: 1400, height: 900 });
  let md = '# Long\n\n';
  for (let i = 1; i <= 300; i++) md += `## Heading ${i}\n\nParagraph ${i} with a few words so the page is long.\n\n`;
  await plantText(page, '/demo/long.md', md);
  await open(page, '/demo/long.md');
  await page.waitForTimeout(1200);
  const pageTop = () => page.evaluate(() => Math.round(document.scrollingElement.scrollTop));
  const wheelOver = async (label, sel) => {
    await page.evaluate(() => { document.scrollingElement.scrollTop = 0; });
    const pt = await page.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; }, sel);
    if (!pt) { console.log(`${label}: not shown`); return; }
    await page.mouse.move(...pt); await page.waitForTimeout(700);
    const a = await pageTop(); await page.mouse.wheel(0, 300); await page.waitForTimeout(500);
    console.log(`${label}: page ${a}->${await pageTop()}`);
  };
  await wheelOver('rail', '.marxy-rail');
  await page.evaluate(() => window.marxy?.handle?.open?.('marxy:tray'));
  await page.waitForTimeout(1200);
  await wheelOver('app page (tray) over the document', '.marxy-apppage');
};
