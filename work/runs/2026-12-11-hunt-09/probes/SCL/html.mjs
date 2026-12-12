const T = (p, ms, l) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('TIMEOUT ' + l)), ms))]);
export default async ({ boot, open }) => {
  const page = await boot('site/harbour-notice.html');
  page.on('crash', () => console.log('CRASH event'));
  await page.waitForTimeout(2500);
  for (const [step, fn] of [['ctrl+f', () => page.keyboard.press('Control+f')], ['type', () => page.keyboard.type('the')], ['wait', () => page.waitForTimeout(1200)]]) {
    try { await T(fn(), 10000, step); console.log('ok', step); } catch (e) { console.log('FAIL', step, e.message); }
  }
  console.log(await T(page.textContent('.marxy-find-count'), 5000, 'count').catch(e => e.message));
  for (let i = 0; i < 40; i++) {
    try { await T(page.keyboard.press('Enter'), 10000, 'enter' + i); } catch (e) { console.log('FAIL enter', i, e.message); break; }
    await page.waitForTimeout(40);
  }
  console.log('done', await T(page.textContent('.marxy-find-count'), 5000, 'count2').catch(e => e.message));
};
