export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  console.log('__h', await page.evaluate(() => typeof window.marxy?.handle));
  for (const n of ['a', 'b', 'c']) await plantText(page, `/demo/${n}.md`, `# ${n.toUpperCase()}\n\nbody ${n}\n`);
  const st = () => page.evaluate(() => JSON.stringify({ h1: document.querySelector('article h1')?.textContent, tabs: [...document.querySelectorAll('[role=tab]')].map((t) => t.textContent.trim().slice(0, 8)), sel: [...document.querySelectorAll('[role=tab]')].filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent.trim().slice(0, 8)), notices: [...document.querySelectorAll('.marxy-notice')].map((n) => n.textContent.slice(0, 60)) }));
  // three opens at once, middle one missing, as a system open of several files does
  await page.evaluate(() => { const p = window.marxy.handle.panes(); for (const f of ['/demo/a.md', '/demo/missing.md', '/demo/b.md', '/demo/a.md', '/demo/c.md']) void p.openIn('focused', f); });
  await page.waitForTimeout(2500);
  console.log('after burst', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await page.waitForTimeout(1200); console.log('back', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await page.waitForTimeout(1200); console.log('back', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await page.waitForTimeout(1200); console.log('back', await st());
};
