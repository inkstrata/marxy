export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/h/.hid/inner.txt', 'inner');
  await plantText(page, '/demo/h/a.txt', 'a');
  await plantText(page, '/demo/h/b.txt', 'b');
  const st = (l) => page.evaluate((l) => {
    const cols = [...document.querySelectorAll('[data-marxy-app-page="files"] [data-marxy-ex-col]')].map((c) => `${c.dataset.marxyExCol.split('/').pop()||'/'}[${[...c.querySelectorAll('[role=option]')].map((r) => (r.classList.contains('marxy-l-cur') ? '*' : '') + r.textContent.trim().slice(0, 10)).join(',')}]`);
    return `${l}: ${cols.join(' | ')} facts=${document.querySelector('.marxy-ex-ft')?.textContent}`;
  }, l).then(console.log);
  await open(page, 'marxy:files:/demo/h', 1500);
  await page.keyboard.press('.');
  await page.waitForTimeout(400);
  await st('hidden on');
  await page.focus('[data-marxy-ex-col="/demo/h"] .marxy-ex-body');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(500);
  await st('cursor first (.hid)');
  await page.keyboard.press('.');
  await page.waitForTimeout(500);
  await st('hidden off');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);
  await st('right');
};
