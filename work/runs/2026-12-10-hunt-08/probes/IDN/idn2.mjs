// IDN-02/03: the tray page's note field and Remove button across the page's own rebuild.
export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# A\n\nOne.\n\nTwo.\n\nThree.\n\nFour.\n');
  await open(page, A);
  await page.waitForTimeout(600);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  const seed = () => page.evaluate(async () => {
    const t = await import('/src/tray/tray.ts');
    t.clearTray();
    for (const [i, w] of ['One.', 'Two.', 'Three.', 'Four.'].entries()) t.collect({ path: '/r/a.md', first: i * 2 + 3, last: i * 2 + 3, text: w, note: '' });
  });
  const pieces = () => page.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((p) => `${p.text}:${p.note}`));
  await seed();
  await page.evaluate(`${hnd}.open('marxy:tray', { target: 'other' })`);
  await page.waitForSelector('.marxy-piece-note', { timeout: 10000 });
  // A: draft in a note field, then another piece is collected elsewhere
  const f = page.locator('[data-marxy-piece="2"] .marxy-piece-note');
  await f.click();
  await page.keyboard.type('half-typed draft');
  await page.evaluate(async () => (await import('/src/tray/tray.ts')).collect({ path: '/r/a.md', first: 9, last: 9, text: 'Five.', note: '' }));
  await page.waitForTimeout(300);
  console.log('A: field after a collect elsewhere:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.marxy-piece-note')].map((i) => i.value))), 'active', await page.evaluate(() => document.activeElement?.className));
  await page.keyboard.type('X');
  console.log('A: pieces', JSON.stringify(await pieces()));
  // B: note typed on piece 2, then click Remove on piece 0
  await seed();
  await page.waitForTimeout(300);
  await page.locator('[data-marxy-piece="2"] .marxy-piece-note').click();
  await page.keyboard.type('note for three');
  await page.locator('[data-marxy-piece="0"] [data-marxy-page-act="remove"]').click();
  await page.waitForTimeout(300);
  console.log('B: pieces after one click on Remove of piece 0:', JSON.stringify(await pieces()));
  await page.locator('[data-marxy-piece="0"] [data-marxy-page-act="remove"]').click();
  await page.waitForTimeout(300);
  console.log('B: after a second click:', JSON.stringify(await pieces()));
};
