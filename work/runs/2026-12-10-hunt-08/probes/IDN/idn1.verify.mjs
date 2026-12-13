// IDN-01 (reorder variant), IDN-02 (Up button), IDN-03 (typing "d" after a rebuild).
export default async ({ boot, plantText, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/r/a.md', '# A\n\nOne.\n\nTwo.\n\nThree.\n\nFour.\n');
  await open(page, '/r/a.md');
  await page.waitForTimeout(600);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  const seed = () => page.evaluate(async () => {
    const m = await import('/src/proposals/state.ts');
    m.setProposals({ ...m.proposalsNow(), notes: true });
    const t = await import('/src/tray/tray.ts');
    t.clearTray();
    for (const [i, w] of ['One.', 'Two.', 'Three.', 'Four.'].entries()) t.collect({ path: '/r/a.md', first: i * 2 + 3, last: i * 2 + 3, text: w, note: '' });
  });
  const pieces = () => page.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((p) => `${p.text}:${p.note}`));
  await seed();
  // IDN-01: note on piece 2 (Two.), tray reordered (Two. moves to index 0) before Enter
  await page.evaluate(`${hnd}.frame().left.show('notes', undefined, false)`);
  await page.waitForSelector('.marxy-drawer [data-marxy-left-row="t|1"]', { timeout: 10000 });
  await page.evaluate(`${hnd}.frame().left.focusPanel()`);
  await page.keyboard.press('Home');
  for (let i = 0; i < 12; i++) { const c = await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c === 't|1') break; await page.keyboard.press('j'); }
  await page.keyboard.press('e');
  await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.dataset.marxyLeftField === 'edit', null, { timeout: 10000 });
  await page.keyboard.type('NOTE FOR TWO');
  await page.evaluate(async () => (await import('/src/tray/tray.ts')).movePiece(1, -1));
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  console.log('IDN-01 pieces', JSON.stringify(await pieces()));
  await page.keyboard.press('Escape');
  // tray page
  await seed();
  await page.evaluate(`${hnd}.open('marxy:tray', { target: 'other' })`);
  await page.waitForSelector('.marxy-piece-note', { timeout: 10000 });
  // IDN-02: Up on piece 2 right after typing a note
  await page.locator('[data-marxy-piece="2"] .marxy-piece-note').click();
  await page.keyboard.type('n3');
  await page.locator('[data-marxy-piece="2"] [data-marxy-page-act="up"]').click();
  await page.waitForTimeout(300);
  console.log('IDN-02 after 1st Up', JSON.stringify(await pieces()));
  await page.locator('[data-marxy-piece="2"] [data-marxy-page-act="up"]').click();
  await page.waitForTimeout(300);
  console.log('IDN-02 after 2nd Up', JSON.stringify(await pieces()));
  // IDN-03: draft in a field, collect elsewhere, type "dd"
  await seed();
  await page.waitForTimeout(300);
  await page.locator('[data-marxy-piece="1"] .marxy-piece-note').click();
  await page.keyboard.type('ab');
  await page.evaluate(async () => (await import('/src/tray/tray.ts')).collect({ path: '/r/a.md', first: 9, last: 9, text: 'Five.', note: '' }));
  await page.waitForTimeout(300);
  console.log('IDN-03 active', await page.evaluate(() => document.activeElement?.className));
  await page.keyboard.type('cd');
  await page.waitForTimeout(300);
  console.log('IDN-03 pieces after typing cd', JSON.stringify(await pieces()));
};
