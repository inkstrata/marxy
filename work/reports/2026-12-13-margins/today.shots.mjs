// Today's page at the window's size, with the Drawer docked (as a first window that has room opens) and folded to the
// rail, and where the column sits.
// From apps/desktop: node scripts/shots.mjs ../../work/reports/2026-12-13-margins/today.shots.mjs --size 1920x1080
const geometry = (page) => page.evaluate(() => {
  const a = document.querySelector('.marxy-pane:not([hidden]) > .marxy-article:not([hidden])') ?? document.querySelector('.marxy-article');
  const p = a?.closest('.marxy-pane');
  const r = a.getBoundingClientRect();
  const pr = p.getBoundingClientRect();
  const cs = getComputedStyle(a);
  const pl = parseFloat(cs.paddingLeft);
  const text = { left: r.left + pl, right: r.right - parseFloat(cs.paddingRight) };
  return {
    window: innerWidth,
    pane: { left: Math.round(pr.left), right: Math.round(pr.right), width: Math.round(pr.width) },
    text: { left: Math.round(text.left), right: Math.round(text.right), width: Math.round(text.right - text.left) },
    leftGap: Math.round(text.left - pr.left),
    rightGap: Math.round(pr.right - text.right),
    textShare: +((text.right - text.left) / pr.width).toFixed(2),
  };
});
export default async ({ boot, shot, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.waitForTimeout(600);
  console.log('md', JSON.stringify(await geometry(page)));
  await shot(page, 'md');
  await page.keyboard.press('Alt+1');
  await page.waitForTimeout(600);
  console.log('md-rail', JSON.stringify(await geometry(page)));
  await shot(page, 'md-rail');
  await page.keyboard.press('Alt+1');
  await page.waitForTimeout(400);
  for (const [name, path] of [['code', '/demo/src/indexer.rs'], ['essay', '/demo/reading/on-the-measure.md']]) {
    await open(page, path);
    await page.waitForTimeout(600);
    console.log(name, JSON.stringify(await geometry(page)));
    await shot(page, name);
  }
};
