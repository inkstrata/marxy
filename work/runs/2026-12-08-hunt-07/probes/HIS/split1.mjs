export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const n of ['a', 'b', 'c', 'd']) await plantText(page, `/demo/${n}.md`, `# ${n.toUpperCase()}\n\nbody ${n}\n`);
  const st = () => page.evaluate(() => { const p = window.marxy.handle.panes(); return JSON.stringify({ focused: p.focused.slot, panes: p.panes.map((x) => [x.slot, (x.path() || '').split('/').pop()]), tabs: [...document.querySelectorAll('[role=tab]')].map((t) => t.textContent.trim().slice(0, 6)) }); });
  const w = () => page.waitForTimeout(1200);
  await open(page, '/demo/a.md'); await open(page, '/demo/b.md'); await w();
  await page.evaluate(() => window.marxy.handle.open('/demo/c.md', { target: 'other' })); await w();
  await page.evaluate(() => window.marxy.handle.open('/demo/d.md')); await w();
  console.log('setup', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await w(); console.log('back in focused', await st());
  await page.keyboard.press('Control+Alt+ArrowLeft'); await w(); console.log('focus other', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await w(); console.log('back in other', await st());
  await page.keyboard.press('Alt+ArrowRight'); await w(); console.log('fwd in other', await st());
  // close the left pane (Alt+W closes tab; use pane close through handle)
  await page.evaluate(() => { const p = window.marxy.handle.panes(); p.close ? p.close(p.panes[0]) : null; }); await w();
  console.log('left pane closed', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await w(); console.log('back after close', await st());
  await page.keyboard.press('Alt+ArrowRight'); await w(); console.log('fwd after close', await st());
};
