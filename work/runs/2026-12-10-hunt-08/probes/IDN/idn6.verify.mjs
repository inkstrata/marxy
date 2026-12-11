// "Close the tabs to the right" with Pairs on and two panes: the menu's tab object is replaced by the show.
export default async ({ boot, plantText, open }) => {
  const names = ['a', 'b', 'c', 'd', 'e'];
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const n of names) await plantText(page, `/r/${n}.md`, `# ${n}\n\nbody ${n}\n`);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  const withPairs = process.env.IDN_PAIRS !== '0';
  await page.evaluate(async (on) => {
    const m = await import('/src/proposals/state.ts');
    m.setProposals({ ...m.proposalsNow(), pairs: on });
  }, withPairs);
  for (const n of names) await open(page, `/r/${n}.md`);
  await page.waitForTimeout(500);
  await page.evaluate(`${hnd}.open('/r/b.md', { target: 'other' })`);
  await page.waitForTimeout(500);
  await page.evaluate(`${hnd}.panes().focus(${hnd}.panes().panes[0])`);
  const row = () => page.evaluate(() => [...document.querySelectorAll('.marxy-tab')].map((t) => t.getAttribute('aria-label')));
  console.log('pairs', withPairs, 'row before', await row(), 'shown', await page.evaluate(`${hnd}.panes().panes.map((p) => p.path())`));
  await page.locator('.marxy-tab', { hasText: 'c.md' }).first().click({ button: 'right' });
  await page.waitForTimeout(300);
  console.log('menu', await page.evaluate(() => [...document.querySelectorAll('[role=menuitem], .marxy-menu-item, .marxy-menu button')].map((e) => e.textContent.trim())));
  await page.getByText('Close the tabs to the right').first().click();
  await page.waitForTimeout(1200);
  console.log('row after', await row(), 'shown', await page.evaluate(`${hnd}.panes().panes.map((p) => p.path())`));
};
