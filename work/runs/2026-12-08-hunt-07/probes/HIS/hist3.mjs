export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const long = (tag, n) => Array.from({ length: n }, (_, i) => `line ${tag} ${i + 1} some text to fill the row`).join('\n') + '\n';
  for (const n of ['a', 'b', 'c']) await plantText(page, `/demo/${n}.txt`, long(n, 3000));
  const st = () => page.evaluate(() => JSON.stringify({ y: Math.round(scrollY), shown: (document.querySelector('article')||document.body).innerText.slice(0,14).replace(/s+/g,' '), sel: [...document.querySelectorAll('[role=tab]')].filter(t=>t.getAttribute('aria-selected')==='true'||t.classList.contains('active')).map(t=>t.textContent.trim().slice(0,8)) }));
  const settle = () => page.waitForTimeout(900);
  await open(page, '/demo/a.txt'); await settle();
  await page.evaluate(() => window.scrollTo(0, 2500)); await settle();
  await open(page, '/demo/b.txt'); await settle();
  await page.evaluate(() => window.scrollTo(0, 1500)); await settle();
  console.log('b scrolled', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await page.waitForTimeout(2500); console.log('back to a', await st());
  await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find(t => t.textContent.includes('b.txt')).click()); await page.waitForTimeout(2500); console.log('tab click b', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await page.waitForTimeout(2500); console.log('back (history) ', await st());
  await page.keyboard.press('Alt+ArrowRight'); await page.waitForTimeout(2500); console.log('fwd', await st());
};
