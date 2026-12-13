export default async ({ boot, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const run = async (label, pre) => {
    await pre();
    const n0 = await page.evaluate(() => window.marxy.handle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length);
    await page.mouse.click(720, 450);
    await page.keyboard.press('Control+KeyA'); await page.keyboard.press('Control+KeyC'); await page.waitForTimeout(1500);
    const r = await page.evaluate((n0) => { const w = window.marxy.handle.shell.calls.filter((c) => c.method === 'clipboardWriteItem'); if (w.length <= n0) return { w: 0, sel: getSelection().toString().length }; const t = new TextDecoder().decode(w[w.length - 1].args[0].find((r) => /plain/.test(r.type)).bytes); return { w: w.length - n0, len: t.length, head: t.slice(0, 40), sel: getSelection().toString().length }; }, n0);
    console.log(label, JSON.stringify(r));
  };
  await run('boot only', async () => { await page.waitForTimeout(1500); });
  await run('after open md', async () => { await open(page, '/demo/plans/pg16-upgrade-plan.md'); await page.waitForTimeout(1500); });
  await run('after open txt', async () => { await open(page, '/demo/reading/tide-table.txt'); await page.waitForTimeout(1500); });
  await run('after open md again', async () => { await open(page, '/demo/notes/2026-10-14.md'); await page.waitForTimeout(1500); });
};
