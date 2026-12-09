export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/a.md', '# A\n\nx\n');
  await plantText(page, '/demo/img.png', 'not really');
  const st = () => page.evaluate(() => { const p = window.marxy.handle.panes(); return JSON.stringify({ path: p.focused.path(), doc: window.marxy.handle.openDocument() ? 'doc' : 'none', back: [...document.querySelectorAll('button')].filter((b) => /back/i.test(b.getAttribute('aria-label') || b.title || '')).map((b) => b.disabled) }); });
  const w = () => page.waitForTimeout(1200);
  await open(page, '/demo/a.md'); await w();
  await page.evaluate(() => window.marxy.handle.open('/demo')).catch((e) => console.log('open dir err', String(e))); await w();
  console.log('on folder page', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await w(); console.log('Alt+Left', await st());
  await page.keyboard.press('Alt+ArrowRight'); await w(); console.log('Alt+Right', await st());
  const btn = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((b) => /back/i.test(b.getAttribute('aria-label') || b.title || '')); if (b) b.click(); return !!b; });
  await w(); console.log('Back button clicked', btn, await st());
};
