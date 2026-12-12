// IDN-01: a tray piece's note edited in the Notes panel after the tray changed under it.
export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# A\n\nOne.\n\nTwo.\n\nThree.\n\nFour.\n');
  await open(page, A);
  await page.waitForTimeout(600);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  await page.evaluate(async () => {
    const m = await import('/src/proposals/state.ts');
    m.setProposals({ ...m.proposalsNow(), notes: true });
    const t = await import('/src/tray/tray.ts');
    t.clearTray();
    for (const [i, w] of ['One.', 'Two.', 'Three.', 'Four.'].entries()) t.collect({ path: '/r/a.md', first: i * 2 + 3, last: i * 2 + 3, text: w, note: '' });
  });
  const pieces = () => page.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((p) => `${p.text}:${p.note}`));
  await page.evaluate(`${hnd}.frame().left.show('notes', undefined, false)`);
  await page.waitForSelector('.marxy-drawer [data-marxy-left-row="t|2"]', { timeout: 10000 });
  await page.evaluate(`${hnd}.frame().left.focusPanel()`);
  await page.keyboard.press('Home');
  for (let i = 0; i < 12; i++) { const c = await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c === 't|2') break; await page.keyboard.press('j'); }
  console.log('cursor', await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow));
  await page.keyboard.press('e');
  await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.dataset.marxyLeftField === 'edit', null, { timeout: 10000 });
  console.log('label', await page.evaluate(() => document.querySelector('.marxy-drawer')?.textContent.match(/Note on piece \d+/)?.[0]));
  await page.keyboard.type('MY NOTE FOR THREE');
  // the tray changes elsewhere (the tray page's Remove on the first piece)
  await page.evaluate(async () => (await import('/src/tray/tray.ts')).dropPiece(0));
  await page.waitForTimeout(400);
  console.log('field now', await page.evaluate(() => document.activeElement?.tagName + ':' + document.activeElement?.value), '| label', await page.evaluate(() => document.querySelector('.marxy-drawer')?.textContent.match(/Note on piece \d+/)?.[0]));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  console.log('pieces after Enter', JSON.stringify(await pieces()));
  console.log('status', await page.evaluate(() => [...document.querySelectorAll('[role=status],.marxy-say,.marxy-status')].map((e) => e.textContent).join('|')));
};
