// An HTML page's relative links, followed from the Links card: which of them open the file they name.
const doc = `<!doctype html><html><head><title>t</title></head><body>
<a href="plain.md">plain</a> <a href="my%20file.md">encoded space</a> <a href="caf%C3%A9.md">encoded accent</a> <a href="../up.md">up one</a> <a href="./sub2/deep.md">deep</a>
</body></html>`;
const race = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`stalled: ${what}`)), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/sub/page.html', doc);
  for (const [p, t] of [['/demo/sub/plain.md', '# plain\n'], ['/demo/sub/my file.md', '# my file\n'], ['/demo/sub/café.md', '# cafe\n'], ['/demo/up.md', '# up\n'], ['/demo/sub/sub2/deep.md', '# deep\n']]) await plantText(page, p, t);
  await open(page, '/demo/sub/page.html');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1200);
  let labels = [];
  for (const k of ['Alt+2', 'Alt+3', 'Alt+4', 'Alt+5', 'Alt+6', 'Alt+7']) {
    await page.keyboard.press(k);
    await wait(600);
    labels = await race(page.evaluate(() => [...document.querySelectorAll('.marxy-link-row')].map((b) => b.querySelector('.marxy-link-text')?.textContent)), 5000, 'labels');
    console.log('KEY', k, labels.length);
    if (labels.length) break;
  }
  const snapshot = () => page.evaluate(() => ({ current: document.querySelector('[aria-selected=true], [data-marxy-current]')?.textContent?.trim(), h1: document.querySelector('article h1')?.textContent, notices: [...document.querySelectorAll('.marxy-notice, [class*=notice]')].map((n) => n.textContent?.trim()).filter(Boolean).slice(-3) }));
  for (const label of labels) {
    await open(page, '/demo/sub/page.html');
    await wait(700);
    for (const k of ['Alt+2', 'Alt+3', 'Alt+4', 'Alt+5', 'Alt+6', 'Alt+7']) {
      await page.keyboard.press(k);
      await wait(300);
      if ((await page.evaluate(() => document.querySelectorAll('.marxy-link-row').length)) > 0) break;
    }
    await race(page.evaluate((l) => { for (const b of document.querySelectorAll('.marxy-link-row')) if (b.querySelector('.marxy-link-text')?.textContent === l) b.click(); }, label), 5000, 'click');
    await wait(900);
    console.log('CLICK', JSON.stringify(label), JSON.stringify(await race(snapshot(), 5000, 'snapshot')));
  }
};
