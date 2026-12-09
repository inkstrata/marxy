export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/a.md', '# A\n\nx\n');
  const st = () => page.evaluate(() => { const p = window.marxy.handle.panes(); return JSON.stringify({ path: p.focused.path(), doc: window.marxy.handle.openDocument() ? 'doc' : 'none' }); });
  const w = () => page.waitForTimeout(1200);
  await open(page, '/demo/a.md'); await w();
  await page.evaluate(() => window.marxy.handle.open('/demo')); await w();
  console.log('folder', await st());
  for (const k of ['Alt+ArrowLeft', 'Control+[', 'BrowserBack']) { await page.keyboard.press(k).catch(e=>console.log(k,'err')); await w(); console.log(k, await st()); }
  const t = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((b) => /back/i.test(b.getAttribute('aria-label') || b.title || '')); if (b) b.click(); return !!b; }); await w();
  console.log('button', t, await st());
};
