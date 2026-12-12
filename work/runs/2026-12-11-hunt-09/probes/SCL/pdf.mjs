export default async ({ boot, open }) => {
  const page = await boot('reading/the-case-for-ragged-lines.pdf');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.waitForTimeout(2500);
  const info = await page.evaluate(() => {
    const pages = [...document.querySelectorAll('[class*=pdf-page], .marxy-page, [data-marxy-page]')];
    return { n: pages.length, cls: [...new Set([...document.querySelectorAll('#doc *, main *')].map(e=>e.className).filter(c=>typeof c==='string' && /pdf|page/.test(c)))].slice(0,15), text: document.body.innerText.length };
  });
  console.log(JSON.stringify(info));
  await page.mouse.click(720, 450);
  await page.keyboard.press('Control+a'); await page.keyboard.press('Control+c');
  await page.waitForTimeout(600);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  console.log('clip', clip.length, JSON.stringify(clip.slice(0,100)), JSON.stringify(clip.slice(-120)));
  const full = await page.evaluate(async () => document.body.innerText);
  console.log('INNER', full.length, JSON.stringify(full.slice(-150)));
};
