export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const body = Array.from({ length: 200 }, (_, i) => `<p id="p${i}">Paragraph ${i} lorem ipsum dolor sit amet.</p>`).join('');
  await plantText(page, '/demo/tall.html', `<html><head><title>T</title></head><body>${body}</body></html>`);
  await plantText(page, '/demo/other.txt', 'hello');
  const st = (label) => page.evaluate((l) => {
    const w = [...document.querySelectorAll('.marxy-htmlpage')].map((e) => `${Math.round(e.scrollTop)}/${e.scrollHeight - e.clientHeight}`);
    return `${l}: ${w.join(' | ')} tabs=${window.marxy.handle.frame?.()?.tabs.model.tabs.map(t=>t.path.split('/').pop())}`;
  }, label).then(console.log);
  await open(page, '/demo/tall.html', 1500);
  await st('opened');
  await page.evaluate(() => { document.querySelector('.marxy-htmlpage').scrollTop = 1500; });
  await page.waitForTimeout(600);
  await st('scrolled');
  await open(page, '/demo/other.txt');
  await open(page, '/demo/tall.html', 1800);
  await st('after tab switch back');
  await page.evaluate(() => window.marxy.handle.open('/demo/other.txt', { how: 'here' }).catch(()=>{}));
  await page.waitForTimeout(800);
  await st('here other');
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(1800);
  await st('after Back');
};
