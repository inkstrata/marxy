export default async ({ boot, open }) => {
  const page = await boot('reading/tide-table.txt');
  await page.waitForTimeout(2000);
  const n0 = await page.evaluate(() => window.marxy.handle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length);
  await page.mouse.click(720, 450);
  await page.keyboard.press('Control+KeyA'); await page.keyboard.press('Control+KeyC'); await page.waitForTimeout(1500);
  const t = await page.evaluate((n0) => { const w = window.marxy.handle.shell.calls.filter((c) => c.method === 'clipboardWriteItem'); return new TextDecoder().decode(w[w.length - 1].args[0].find((r) => /plain/.test(r.type)).bytes); }, n0);
  console.log(JSON.stringify(t.slice(0, 700)));
};
