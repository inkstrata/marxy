const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
export default async ({ boot, open, plantText, plantBytes }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantBytes(page, '/demo/pics/pic.png', new Uint8Array(png));
  await plantBytes(page, '/demo/pics/sp ace.png', new Uint8Array(png));
  await plantBytes(page, '/demo/pics/C#.png', new Uint8Array(png));
  await plantBytes(page, '/demo/pics/ünï.png', new Uint8Array(png));
  await plantText(page, '/demo/im.md', '# T\n\n![a](pics/pic.png) ![b](./pics/pic.png "t") ![c](<pics/sp ace.png>) ![d](pics/sp%20ace.png) ![e](pics/PIC.png) ![f](pics/%C3%BCn%C3%AF.png) ![g](pics/ünï.png) ![h](pics/C%23.png) ![i](pics/pic.png?x=1#y) ![j](missing.png) ![k](/demo/pics/pic.png) ![l](pics\\pic.png)\n\n[![badge](pics/pic.png)](https://x.test)\n\n![ref][r]\n\n[r]: pics/pic.png\n');
  await open(page, '/demo/im.md');
  await page.waitForTimeout(1200);
  console.log(await page.evaluate(() => [...document.querySelectorAll('article img')].map(i => `${i.alt}: src=${(i.getAttribute('src')||'').slice(0,40)} ok=${i.complete && i.naturalWidth>0} w=${i.getAttribute('width')}`).join('\n')));
  console.log(await page.evaluate(() => document.querySelector('article').innerText.replace(/\s+/g,' ').slice(0,400)));
};
