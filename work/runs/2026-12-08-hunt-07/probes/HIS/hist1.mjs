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
  await open(page, '/demo/c.txt'); await settle();
  console.log('c', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await settle(); console.log('back1', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await settle(); console.log('back2', await st());
  await page.keyboard.press('Alt+ArrowRight'); await page.waitForTimeout(2500); console.log('fwd1', await st());
  // held back key: repeat events
  await page.keyboard.down('Alt'); 
  await page.keyboard.down('ArrowLeft'); await page.keyboard.down('ArrowLeft'); await page.keyboard.down('ArrowLeft');
  await page.keyboard.up('ArrowLeft'); await page.keyboard.up('Alt'); await settle(); console.log('held back', await st());
  // close current tab then back
  await page.keyboard.press('Alt+w'); await settle(); console.log('closed', await st());
  await page.keyboard.press('Alt+ArrowRight'); await settle(); console.log('fwd after close', await st());
  await page.keyboard.press('Alt+ArrowLeft'); await settle(); console.log('back after close', await st());
};
