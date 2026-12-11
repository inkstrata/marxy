// Outline: two quick Alt+Up on one section; the second uses the row drawn before the first move landed?
export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# T\n\n## Alpha\n\nAAA\n\n## Beta\n\nBBB\n\n## Gamma\n\nCCC\n\n## Delta\n\nDDD\n');
  await open(page, A);
  await page.waitForTimeout(600);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  await page.evaluate(`${hnd}.frame().left.show('outline', undefined, false)`);
  await page.waitForSelector('.marxy-drawer [data-marxy-left-row^="h:"]', { timeout: 10000 });
  await page.evaluate(`${hnd}.frame().left.focusPanel()`);
  await page.keyboard.press('Home');
  for (let i = 0; i < 8; i++) { const c = await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c === 'h:delta') break; await page.keyboard.press('j'); }
  const heads = () => page.evaluate(`${hnd}.panes().focused.content.store().snapshot().buffer.text.split('\\n').filter((l) => l.startsWith('##')).join(',')`);
  console.log('before', await heads());
  // fire all in one evaluate-free burst
  for (let k = 0; k < 3; k++) { await page.keyboard.press('Alt+ArrowUp'); await page.waitForTimeout(Number(process.env.GAP ?? 0)); }
  await page.waitForTimeout(1200);
  console.log('after 3 quick Alt+Up on Delta:', await heads());
  console.log('cursor', await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow));
};
