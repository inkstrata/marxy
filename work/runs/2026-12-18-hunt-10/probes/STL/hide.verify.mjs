export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/v/.hid/inner.txt', 'inner');
  await plantText(page, '/demo/v/a.txt', 'a');
  const st = (l) => page.evaluate((l) => {
    const cols = [...document.querySelectorAll('[data-marxy-app-page="files"] [data-marxy-ex-col]')].map((c) => `${c.dataset.marxyExCol}[${[...c.querySelectorAll('[role=option]')].map((r) => (r.classList.contains('marxy-l-cur') ? '*' : '') + r.textContent.trim().slice(0, 10)).join(',')}]`);
    return `${l}: ${cols.join(' | ')}`;
  }, l).then(console.log);
  await open(page, 'marxy:files:/demo/v', 1500);
  await page.keyboard.press('.'); await page.waitForTimeout(400);
  await page.focus('[data-marxy-ex-col="/demo/v"] .marxy-ex-body');
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(500);
  await st('on, cursor');
  await page.keyboard.press('.'); await page.waitForTimeout(500);
  await st('after hide');
  await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  await st('after Enter');
};
