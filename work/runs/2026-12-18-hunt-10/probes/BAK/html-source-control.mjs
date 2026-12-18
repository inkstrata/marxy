export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const body = Array.from({ length: 200 }, (_, i) => `<p id="p${i}">Paragraph ${i} lorem ipsum dolor sit amet.</p>`).join('');
  await plantText(page, '/demo/tall.html', `<html><head><title>T</title></head><body>${body}</body></html>`);
  await plantText(page, '/demo/other.txt', 'hello');
  const st = (l) => page.evaluate((l) => { const e = document.querySelector('.marxy-htmlpage'); return `${l}: html=${e ? Math.round(e.scrollTop) + '/' + (e.scrollHeight - e.clientHeight) : 'none'} mode=${window.marxy.handle.panes().focused.view.mode}`; }, l).then(console.log);
  await open(page, '/demo/tall.html', 1500);
  await page.evaluate(() => { document.querySelector('.marxy-htmlpage').scrollTop = 3000; });
  await page.waitForTimeout(600);
  await st('scrolled read');
  await page.keyboard.press('Control+e');
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+e');
  await page.waitForTimeout(2500);
  await st('back in read after source visit');
  await open(page, '/demo/other.txt');
  await open(page, '/demo/tall.html', 2500);
  await st('after another tab and back');
};
