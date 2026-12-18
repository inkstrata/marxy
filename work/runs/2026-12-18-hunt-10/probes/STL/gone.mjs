export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/g/a.md', '# a\n');
  await plantText(page, '/demo/g/b.md', '# b\n');
  await open(page, 'marxy:files:/demo/g', 1500);
  await page.focus('[data-marxy-ex-col="/demo/g"] .marxy-ex-body');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.marxy.shell.remove('/demo/g/a.md'); window.marxy.shell.remove('/demo/g/b.md'); window.marxy.shell.plant('/demo/g/b.md', new TextEncoder().encode('# B is new\n')); });
  const info = (l) => page.evaluate((l) => `${l}: title=${document.title} tabs=${window.marxy.handle.frame().tabs.model.tabs.map((t) => t.path.split('/').pop()).join(',')} notices=${[...document.querySelectorAll('.marxy-notice')].map((n) => n.textContent.trim().slice(0, 100)).join(' / ')} cur=${document.querySelector('.marxy-l-cur')?.textContent}`, l).then(console.log);
  await info('before');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  await info('after Enter on deleted a.md'); console.log('page text:', JSON.stringify(await page.evaluate(() => document.body.innerText.slice(0, 400)))); console.log('pane:', JSON.stringify(await page.evaluate(() => (document.querySelector('.marxy-pane, [data-marxy-pane]')?.innerText ?? '').slice(0, 300)))); console.log('open path', await page.evaluate(() => window.marxy.handle.currentPath()));
};
