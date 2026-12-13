const doc = '# T\n\nBefore.\n\n- one\n- two\n\n<details><summary>raw</summary>hidden html</details>\n\nAfter.\n';
const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('TIMEOUT')), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/h.md', doc);
  await open(page, '/demo/h.md');
  const vis = () => page.evaluate(() => ({ t: document.querySelector('article').innerText.replace(/\s+/g, ' '), v: document.querySelector('[class*=verb]')?.innerText.split('\n').slice(0, 2).join(' | ') }));
  console.log('start', JSON.stringify(await T(vis())));
  for (let i = 0; i < 4; i++) { await T(page.keyboard.press('j')); await page.waitForTimeout(150); console.log('j', JSON.stringify((await T(vis())).v)); }
  // go to the list
  for (let i = 0; i < 6; i++) { const a = await T(vis()); if (/list/.test(a.v || '')) break; await T(page.keyboard.press('k')); await page.waitForTimeout(150); }
  console.log('on', JSON.stringify((await T(vis())).v));
  await T(page.keyboard.press('v')); await page.waitForTimeout(300);
  console.log('after v:', JSON.stringify((await T(vis())).t));
};
