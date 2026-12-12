export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.waitForTimeout(1500);
  const trial = async (label, act) => {
    await page.evaluate(() => getSelection().removeAllRanges());
    const n0 = await page.evaluate(() => window.marxy.handle.shell.pasteboardNativeWrites);
    await act();
    await page.keyboard.press('Control+a'); await page.waitForTimeout(300);
    const sel = await page.evaluate(() => ({ len: getSelection().toString().length, head: getSelection().toString().slice(0, 50), active: document.activeElement?.tagName }));
    await page.keyboard.press('Control+c'); await page.waitForTimeout(1000);
    const w = await page.evaluate((n0) => window.marxy.handle.shell.pasteboardNativeWrites - n0, n0);
    console.log(label, JSON.stringify(sel), 'marxy writes', w);
  };
  await trial('p click', () => page.locator('#doc p').first().click());
  await trial('mouse 720,450', () => page.mouse.click(720, 450));
  await trial('no click', async () => {});
  await trial('heading click', () => page.locator('#doc h2').first().click());
  console.log(await page.evaluate(() => JSON.stringify(document.querySelector('#doc').getBoundingClientRect())));
};
