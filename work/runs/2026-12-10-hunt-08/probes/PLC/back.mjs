const doc = (tag, n) => `# ${tag}\n\n` + Array.from({ length: n }, (_, p) => `${tag}-P${String(p).padStart(3, '0')} paragraph of text that is long enough to wrap onto a line or two in the reading column of the page.`).join('\n\n') + '\n';
export default async ({ boot, plantText, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/A.md', doc('A', 300));
  await plantText(page, '/demo/B.md', doc('B', 300));
  const at = () => page.evaluate(() => {
    const y = innerHeight * 0.4;
    const el = [...document.querySelectorAll('p')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    return { y: Math.round(scrollY), p: el?.textContent.slice(0, 8) ?? null, title: document.title };
  });
  const sleep = (ms) => page.waitForTimeout(ms);
  const T = (label, pr) => Promise.race([pr, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]).then((r) => { console.log(label, JSON.stringify(r)); return r; });
  await open(page, '/demo/A.md');
  await page.evaluate(() => scrollTo(0, 9000)); await sleep(800);
  await T('A scrolled', at());
  await open(page, '/demo/B.md');
  await page.evaluate(() => scrollTo(0, 5000)); await sleep(800);
  await T('B scrolled', at());
  await page.keyboard.press('Control+['); await sleep(1500);
  await T('A after Back', at());
  await page.keyboard.press('Control+]'); await sleep(1500);
  await T('B after Fwd', at());
  // via the open handle (link / places)
  await open(page, '/demo/A.md');
  await T('A via open', at());
  await open(page, '/demo/B.md');
  await T('B via open', at());
};
