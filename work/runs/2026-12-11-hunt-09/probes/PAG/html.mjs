export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/h.md', '# T\n\nBefore.\n\n<details><summary>raw</summary>hidden html</details>\n\nAfter.\n\n<div style="color:red" onclick="x()">div <b>b</b> <img src="https://e.test/x.png"></div>\n\nEnd.\n');
  await open(page, '/demo/h.md');
  console.log(await page.evaluate(() => document.querySelector('article').innerHTML.replace(/ data-marxy-[a-z-]+="[^"]*"/g,'')));
  for (const k of ['j','j','j','j']) { await page.keyboard.press(k); await page.waitForTimeout(150); console.log(k, await page.evaluate(() => document.querySelector('[class*=verb]')?.innerText.split('\n').slice(0,2).join(' | '))); }
  await page.keyboard.press('v'); await page.waitForTimeout(300);
  console.log('v:', await page.evaluate(() => document.querySelector('article').innerText.replace(/\s+/g,' ')));
};
