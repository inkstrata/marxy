// Three repeated headings; cursor on the third; Alt+Up twice. Bodies are distinct so order shows who moved.
export default async ({ boot, plantText, open }) => {
  const A = '/r/v.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# T\n\n## Same\n\nbody one\n\n## Same\n\nbody two\n\n## Same\n\nbody three\n');
  await open(page, A);
  await page.waitForTimeout(600);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  await page.evaluate(`${hnd}.frame().left.show('outline', undefined, false)`);
  await page.waitForSelector('.marxy-drawer [data-marxy-left-row^="h:"]', { timeout: 10000 });
  await page.evaluate(`${hnd}.frame().left.focusPanel()`);
  await page.keyboard.press('Home');
  const cur = () => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow);
  for (let i = 0; i < 8 && (await cur()) !== 'h:same-3'; i++) await page.keyboard.press('j');
  const order = async () => (await page.evaluate(`${hnd}.panes().focused.content.store().snapshot().buffer.text`)).match(/body \w+/g).join(',');
  console.log('start', await cur(), await order());
  for (let k = 1; k <= 2; k++) {
    await page.keyboard.press('Alt+ArrowUp');
    await page.waitForTimeout(500);
    console.log('after Alt+Up', k, 'cursor', await cur(), 'order', await order());
  }
};
