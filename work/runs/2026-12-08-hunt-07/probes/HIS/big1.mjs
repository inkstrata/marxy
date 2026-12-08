export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL')), ms))]);
  const N = 30000;
  const body = Array.from({ length: N }, (_, i) => `row${i + 1} alpha beta gamma delta epsilon zeta eta theta`).join('\r\n') + '\r\n';
  console.log('bytes', body.length);
  await plantText(page, '/demo/big.txt', body);
  await open(page, '/demo/big.txt', 3000); await page.waitForTimeout(1500);
  console.log('article kids', await page.evaluate(() => ({ kids: document.querySelector('article')?.childElementCount, text: document.querySelector('article')?.innerText.slice(0, 50), banner: [...document.querySelectorAll('.marxy-notice')].map(n => n.textContent.slice(0, 80)) })));
  async function find(q) {
    await T(page.keyboard.press('Control+f')); await page.waitForTimeout(200);
    await page.keyboard.press('Control+a'); await page.keyboard.type(q); await page.waitForTimeout(1500);
    const txt = await page.evaluate(() => (document.querySelector('[role="search"]')?.innerText || 'no bar').replace(/\s+/g, ' '));
    console.log(JSON.stringify(q), '=>', txt, 'y', await page.evaluate(() => Math.round(scrollY)));
    await page.keyboard.press('Escape');
  }
  await T(find('theta row2')).catch(e => console.log(e.message));
  await T(find('theta row29999')).catch(e => console.log(e.message));
  await T(find('row25000 ')).catch(e => console.log(e.message));
  await page.keyboard.press('Control+k'); await page.waitForTimeout(300); await page.keyboard.type(':25000'); await page.waitForTimeout(600); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  console.log('after :25000', await page.evaluate(() => ({ y: Math.round(scrollY), cur: document.querySelector('[data-marxy-cursor], .marxy-cursor')?.textContent?.slice(0, 30), vis: [...document.querySelectorAll('article *')].find(e => e.getBoundingClientRect().top > 0 && e.getBoundingClientRect().top < innerHeight && /row\d+ alpha/.test(e.textContent || ''))?.textContent?.slice(0, 20) })));
};
