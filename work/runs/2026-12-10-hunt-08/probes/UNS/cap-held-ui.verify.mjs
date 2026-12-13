// Stage a change in a file no pane shows, drag its tab to the front by mouse, open files past 48: is the held tab closed by the cap?
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (let i = 0; i < 60; i++) await plantText(page, `/demo/f${i}.txt`, `file ${i}\nalpha\n`);
  await open(page, '/demo/f0.txt');
  const row = () => page.evaluate(() => [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => t.getAttribute('data-marxy-tab-path')));
  const s = await page.evaluate(async () => {
    const h = window.marxy.handle; const held = await import('/src/left/held.ts');
    const st = await held.storeToStage(h, '/demo/f1.txt');
    await st.apply({ range: { start: 0, end: 4 }, replacement: 'STAGED', label: 'stage' });
    return st.snapshot().dirty;
  });
  await page.waitForTimeout(300);
  console.log('staged dirty', s, 'row', JSON.stringify(await row()));
  // drag held tab before the first tab
  const rects = await page.evaluate(() => [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => { const r = t.getBoundingClientRect(); return { p: t.getAttribute('data-marxy-tab-path'), x: r.x, y: r.y, w: r.width, h: r.height }; }));
  const held = rects.find((r) => r.p === '/demo/f1.txt'), first = rects[0];
  if (held !== first) {
    await page.mouse.move(held.x + held.w / 2, held.y + held.h / 2);
    await page.mouse.down();
    await page.mouse.move(first.x + 4, first.y + first.h / 2, { steps: 12 });
    await page.mouse.move(first.x + 3, first.y + first.h / 2, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(300);
  }
  const before = await row();
  console.log('after drag', JSON.stringify(before.slice(0, 3)));
  for (let i = 2; i < 52; i++) await page.evaluate((p) => window.marxy.handle.panes().openIn('focused', p), `/demo/f${i}.txt`);
  await page.waitForTimeout(500);
  const after = await row();
  console.log('tabs', after.length, 'held tab still there:', after.includes('/demo/f1.txt'));
  console.log('notices', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent))));
  console.log('still held in store:', await page.evaluate(async () => (await import('/src/left/held.ts')).heldStores().map((x) => x.snapshot().path).join()));
};
