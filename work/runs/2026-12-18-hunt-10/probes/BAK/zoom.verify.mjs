export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const zoom = (l) => page.evaluate((l) => `${l}: zoom=${[...document.querySelectorAll('.marxy-imgbar-zoom')].map(e=>e.textContent)} slots=${window.marxy.handle.panes().panes.map(p=>p.slot)}`, l).then(console.log);
  for (const closeIdx of [0, 1]) {
    await page.evaluate(() => window.marxy.handle.panes().openIn('other', '/demo/images/boat-ribs.jpg'));
    await page.waitForTimeout(2000);
    await page.evaluate((closeIdx) => { const p = window.marxy.handle.panes(); p.focus(p.panes[closeIdx === 0 ? 1 : 0]); }, closeIdx);
    await page.evaluate(() => document.querySelector('[data-marxy-focus] .marxy-imgbar-zoom')?.closest('section')?.focus());
    // zoom the image pane
    await page.evaluate((closeIdx) => { const p = window.marxy.handle.panes(); const img = p.panes.find(x => x.path().includes('boat-ribs')); p.focus(img); }, closeIdx);
    for (let i = 0; i < 3; i++) { await page.keyboard.press('='); await page.waitForTimeout(200); }
    await zoom(`closeIdx=${closeIdx} zoomed`);
    await page.evaluate((closeIdx) => { const p = window.marxy.handle.panes(); return p.close(p.panes[closeIdx]); }, closeIdx);
    await page.waitForTimeout(1500);
    await zoom(`closeIdx=${closeIdx} after close`);
    break;
  }
};
