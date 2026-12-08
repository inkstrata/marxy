export default async ({ boot, shot, open }) => {
  const page = await boot('images/tide-chart.png');
  await page.waitForTimeout(800);
  const st = (l) => page.evaluate((l) => { const m = document.querySelector('.marxy-viewer-mount'); const f = document.querySelector('.marxy-foot'); const s = document.querySelector('.marxy-imgstage'); return { l, foot: !!f, attr: document.querySelectorAll('[data-marxy-foot]').length, mountBottom: m && Math.round(m.getBoundingClientRect().bottom), stageBottom: s && Math.round(s.getBoundingClientRect().bottom), footTop: f && Math.round(f.getBoundingClientRect().top), vh: innerHeight, active: document.activeElement?.className }; }, l);
  console.log(JSON.stringify(await st('start')));
  await page.click('.marxy-imgbar-strip'); await page.waitForTimeout(400);
  console.log(JSON.stringify(await st('strip off')));
  await page.click('.marxy-imgbar-strip'); await page.waitForTimeout(400);
  console.log(JSON.stringify(await st('strip on')));
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500);
  console.log(JSON.stringify(await st('next')));
  // click a foot item then arrow
  const items = await page.$$('.marxy-foot-item'); await items[3].click(); await page.waitForTimeout(600);
  console.log(JSON.stringify(await st('clicked item 3')), await page.evaluate(()=>document.querySelector('.marxy-imgpos')?.textContent));
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(600);
  console.log(await page.evaluate(()=>document.querySelector('.marxy-imgbar-pos')?.textContent));
  await open(page, '/demo/data/gauges.sqlite'); await page.waitForTimeout(500);
  console.log(JSON.stringify(await st('sqlite')));
  await shot(page, 'sqlite-after-image');
};
