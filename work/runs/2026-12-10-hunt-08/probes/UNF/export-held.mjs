// A file staged by Replace that no pane shows, ticked in Places: does the Export bundle count its unsaved changes as patches?
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const rv = '/demo/plans/2026-10-01-quarterly-database-migration-readiness-review.md';
  await page.evaluate(async (p) => {
    const h = window.marxy.handle; const held = await import('/src/left/held.ts');
    const st = await held.storeToStage(h, p);
    await st.apply({ range: { file: p, start: 0, end: 2 }, replacement: 'STAGED', label: 'stage', baseVersion: st.snapshot().version });
  }, rv);
  await page.click('button[aria-label="Places"]'); await page.waitForTimeout(800);
  const row = page.locator('.marxy-l-row', { hasText: '2026-10-01-quarterly' }).first();
  console.log('row', await row.count());
  await row.click(); await page.keyboard.press('Space'); await page.waitForTimeout(400);
  console.log('SEL', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.marxy-l-sel')].map((n) => n.textContent.slice(0, 50)))));
  await page.click('button[aria-label="Export"]'); await page.waitForTimeout(700);
  console.log('EXPORT1', JSON.stringify(await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').match(/WHAT.{0,260}/)?.[0])));
  await page.getByText('The files ticked in Places', { exact: false }).first().click(); await page.waitForTimeout(300);
  const zip = page.getByText('zip bundle', { exact: false }).first();
  console.log('zip', await zip.count()); if (await zip.count()) await zip.click(); await page.waitForTimeout(500);
  console.log('EXPORT2', JSON.stringify(await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').match(/In the bundle.{0,400}/)?.[0])));
  console.log('TAB', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => t.getAttribute('data-marxy-tab-path').slice(-30) + (t.querySelector('.marxy-tab-close[data-marxy-dirty]') ? ' *DIRTY*' : '')))));
};
