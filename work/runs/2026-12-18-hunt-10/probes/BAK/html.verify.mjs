export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const body = Array.from({ length: 200 }, (_, i) => `<p>Paragraph ${i} lorem ipsum dolor sit amet.</p>`).join('');
  for (const i of [0,1]) await plantText(page, `/demo/tall2-${i}.html`, `<html><head><title>T</title></head><body>${body}</body></html>`);
  const st = (l) => page.evaluate((l) => { const e = document.querySelector('.marxy-htmlpage'); return `${l}: html=${e ? Math.round(e.scrollTop) + '/' + (e.scrollHeight - e.clientHeight) : 'none'}`; }, l).then(console.log);
  let n=0; for (const keys of [[], ['PageDown']]) {
    await open(page, `/demo/tall2-${n}.html`, 1500);
    await page.evaluate(() => { document.querySelector('.marxy-htmlpage').scrollTop = 2000; });
    await page.waitForTimeout(600);
    await page.keyboard.press('Control+e'); await page.waitForTimeout(1500);
    for (const k of keys) { await page.keyboard.press(k); await page.waitForTimeout(500); }
    await page.keyboard.press('Control+e'); await page.waitForTimeout(2500);
    n++; await st(`keys=${keys.join('+') || 'none'}`);
  }
};
