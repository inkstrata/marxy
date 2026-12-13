const mk = (cols, rows) => Array.from({ length: cols }, (_, i) => 'col' + i).join(',') + '\n' + Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (c === 2 ? ('long text value for row ' + r + ' ').repeat(8) : 'v' + c)).join(',')).join('\n') + '\n';
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/h.csv', mk(5, 4000));
  await open(page, '/demo/h.csv'); await page.waitForTimeout(2500);
  const read = () => page.evaluate(() => { const t = document.querySelector('.marxy-reading-table'); const sc = t.closest('.marxy-reading-scroll'); return { tw: Math.round(t.getBoundingClientRect().width), room: sc.clientWidth, sw: sc.scrollWidth, head: [...t.tHead.rows[0].cells].map(c => c.style.minWidth), more: sc.getAttribute('data-marxy-more'), n: t.querySelectorAll('tbody tr').length }; });
  console.log('1440', JSON.stringify(await read()));
  await page.setViewportSize({ width: 600, height: 900 }); await page.waitForTimeout(1500);
  console.log('600 ', JSON.stringify(await read()));
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(1500);
  console.log('1440', JSON.stringify(await read()));
  await page.setViewportSize({ width: 600, height: 900 });
  await await open(page, '/demo/h.csv'); await page.waitForTimeout(2500);
  console.log('600 fresh (reload)', JSON.stringify(await read().catch(e => e.message)));
};
