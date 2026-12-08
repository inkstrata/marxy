const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
export default async ({ boot, shot, open, plantBytes }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const race = (p, l) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT ' + l), 10000))]);
  for (let i = 0; i < 4000; i++) await plantBytes(page, `/demo/many/img${String(i).padStart(5, '0')}.png`, PNG);
  await race(open(page, '/demo/many/img02000.png'), 'open');
  await page.waitForTimeout(800);
  const st = (l) => page.evaluate((l) => { const f = document.querySelector('.marxy-foot'); return { l, items: document.querySelectorAll('.marxy-foot-item').length, sl: f?.scrollLeft, sw: f?.scrollWidth, cw: f?.clientWidth, sel: document.querySelector('.marxy-foot-item[aria-selected=true]')?.getAttribute('data-marxy-foot-item') }; }, l);
  console.log(JSON.stringify(await race(st('open'), 'st')));
  for (let k = 0; k < 5; k++) { const t = Date.now(); await race(page.keyboard.press('ArrowRight'), 'key'); await page.waitForTimeout(300); console.log(k, Date.now() - t, JSON.stringify(await race(st('step'), 'st'))); }
  await shot(page, 'many');
};
