export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const long = (tag, n) => Array.from({ length: n }, (_, i) => `line ${tag} ${i + 1} some text to fill the row`).join('\n') + '\n';
  for (const n of ['a', 'b']) await plantText(page, `/demo/${n}.txt`, long(n, 3000));
  const st = () => page.evaluate(() => JSON.stringify({ y: Math.round(scrollY), sel: [...document.querySelectorAll('[role=tab]')].filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent.trim().slice(0, 8)) }));
  const w = () => page.waitForTimeout(1200);
  await open(page, '/demo/a.txt'); await w();
  await page.evaluate(() => window.scrollTo(0, 2500)); await w();
  console.log('a scrolled', await st());
  await open(page, '/demo/b.txt'); await w();
  await page.keyboard.press('Alt+w'); await w(); console.log('closed b (a shows)', await st());
  await open(page, '/demo/b.txt'); await w(); console.log('b opened by command after close', await st());
  await open(page, '/demo/a.txt'); await w(); console.log('a by open', await st());
  await page.keyboard.press('Alt+w'); await w(); console.log('closed a', await st());
  await open(page, '/demo/a.txt'); await w(); console.log('a opened by command after close', await st());
  await page.keyboard.press('Alt+w'); await w();
  await page.keyboard.press('Control+Shift+t'); await w(); console.log('a reopened Ctrl+Shift+T', await st());
};
