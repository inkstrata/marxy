export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const filler = ('Words that fill a line of text so the file is big enough to be read as lines. '.repeat(3) + '\n\n').repeat(1000);
  let md = '# Big\n\n';
  for (let i = 0; i < 24; i++) md += filler + (i === 20 ? '## Target\n\nhere\n\n' : '');
  await plantText(page, '/demo/big.md', md);
  await plantText(page, '/demo/link.md', '# Link\n\n[go](big.md#target)\n');
  await open(page, '/demo/link.md');
  await page.waitForTimeout(800);
  const t = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]);
  await page.click('#doc a[href="big.md#target"]');
  await page.waitForTimeout(3000);
  console.log(JSON.stringify(await t(page.evaluate(() => {
    const d = document.getElementById('doc');
    const seen = [...d.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.getBoundingClientRect().top > 60 && e.getBoundingClientRect().top < innerHeight).map((e) => e.textContent.slice(0, 24));
    return { title: document.title, text: d.innerText.replace(/\s+/g, " ").slice(0, 700), cls: [...d.parentElement.querySelectorAll("[class*=lines]")].length };
  }))));
};
