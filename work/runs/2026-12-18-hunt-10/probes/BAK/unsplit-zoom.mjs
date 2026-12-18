export default async ({ boot, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const zoom = (l) => page.evaluate((l) => `${l}: zoomText=${[...document.querySelectorAll('.marxy-imgbar-zoom')].map(e=>e.textContent)} panes=${window.marxy.handle.panes().panes.length} slots=${window.marxy.handle.panes().panes.map(p=>p.slot+':'+p.path().split('/').pop())}`, l).then(console.log);
  await page.evaluate(() => window.marxy.handle.panes().openIn('other', '/demo/images/boat-ribs.jpg'));
  await page.waitForTimeout(2000);
  await zoom('image in right pane');
  await page.evaluate(() => { const p = window.marxy.handle.panes(); p.focus(p.panes[1]); document.querySelector('[data-marxy-focus] .marxy-imgbar-zoom')?.closest('section')?.focus(); });
  await page.waitForTimeout(300);
  for (let i = 0; i < 3; i++) { await page.keyboard.press('='); await page.waitForTimeout(200); }
  await zoom('zoomed');
  await page.evaluate(() => { const p = window.marxy.handle.panes(); return p.close(p.panes[0]); });
  await page.waitForTimeout(1500);
  await zoom('left pane closed');
};
