import { zip } from './lib.mjs';
export default async ({ boot, plantBytes, open }) => {
  const names = ['a.md','a.js','a.json','a.log','a.patch','a.png','a.mp3','a.zip','a.ttf','a.bin','a.html','a.pdf','a.csv','a.exe'];
  const z = zip(names.map((n, i) => ({ name: 'd/' + n, data: 'x'.repeat(i < 2 ? 1000 : 100) })));
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantBytes(page, '/demo/k.zip', z); await open(page, '/demo/k.zip', 1500);
  await page.evaluate(() => (window.marxy.handle.frame ?? window.__marxyHandle.frame)().left.show('metadata', undefined, false)).catch((e)=>console.log('ERR',e.message));
  await page.waitForTimeout(800);
  console.log('###', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.marxy-arch-ranked')].map(r => r.innerText.replace(/\n+/g,' ') + ' w=' + (r.querySelector('.marxy-rank-bar i')?.style.width)))));
};
