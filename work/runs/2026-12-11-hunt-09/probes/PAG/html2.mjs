export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/h.md', '# T\n\nBefore.\n\n<details><summary>raw</summary>hidden html</details>\n\nAfter.\n\n<div>first</div>\n<div>second</div>\n\nEnd.\n');
  await open(page, '/demo/h.md');
  const st = () => page.evaluate(() => document.querySelector('[class*=verb]')?.innerText.split('\n').slice(0,2).join(' | '));
  console.log('start', await st());
  for (const k of ['l','j','j','j','j','j','k','k','k','k']) { await page.keyboard.press(k); await page.waitForTimeout(150); console.log(k, await st()); }
  console.log(await page.evaluate(() => [...document.querySelector('article').childNodes].map(n => n.nodeType === 3 ? 'TEXT:' + JSON.stringify(n.textContent) : n.nodeName + ' s=' + n.getAttribute?.('data-marxy-s')).join('\n')));
};
