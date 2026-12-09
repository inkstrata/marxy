export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL')), ms))]);
  const mk = (n) => Array.from({ length: n }, (_, i) => `row${i + 1} alpha beta gamma delta`).join('\n') + '\n';
  await plantText(page, '/demo/small.txt', mk(50));
  await plantText(page, '/demo/big2.txt', mk(60000));
  async function find(q) {
    await T(page.keyboard.press('Control+f')); await page.waitForTimeout(200);
    await page.keyboard.press('Control+a'); await page.keyboard.type(q); await page.waitForTimeout(2000);
    console.log(JSON.stringify(q), '=>', await page.evaluate(() => (document.querySelector('[role="search"]')?.innerText || 'no bar').replace(/\s+/g, ' ')));
    await page.keyboard.press('Escape');
  }
  for (const f of ['small', 'big2']) {
    await open(page, `/demo/${f}.txt`, f === 'big2' ? 3000 : undefined); await page.waitForTimeout(1500);
    console.log(f, 'bytes', f === 'big2' ? mk(60000).length : mk(50).length);
    for (const q of ['delta row2', 'delta']) await T(find(q)).catch((e) => console.log(q, e.message));
  }
};
