export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const long = (tag, n) => Array.from({ length: n }, (_, i) => `line ${tag} ${i + 1} some text to fill the row`).join('\n') + '\n';
  for (const n of ['a', 'b', 'c', 'd']) await plantText(page, `/demo/${n}.txt`, long(n, 3000));
  const y = () => page.evaluate(() => Math.round(scrollY));
  const S = () => page.waitForTimeout(1500);
  const scroll = async (v) => { await page.evaluate((v) => window.scrollTo(0, v), v); await S(); };
  // Control: Back then open b by command (no Forward)
  await open(page, '/demo/a.txt'); await S(); await scroll(2500);
  await open(page, '/demo/b.txt'); await S(); await scroll(1500);
  await page.keyboard.press('Alt+ArrowLeft'); await S(); console.log('CONTROL back to a', await y());
  await open(page, '/demo/b.txt'); await S(); console.log('CONTROL open b by command after Back (expect 1500)', await y());
  // Forward case on fresh files c,d
  await open(page, '/demo/c.txt'); await S(); await scroll(2500);
  await open(page, '/demo/d.txt'); await S(); await scroll(1500);
  await page.keyboard.press('Alt+ArrowLeft'); await S(); console.log('back to c', await y());
  await page.keyboard.press('Alt+ArrowRight'); await S(); console.log('FORWARD to d (expect 1500)', await y());
  await page.keyboard.press('Alt+ArrowLeft'); await S(); console.log('back to c again (expect 2500)', await y());
};
