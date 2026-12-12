export const enc = new TextEncoder();
export async function setup(page, plantText, open, name, text) {
  const p = `/demo/${name}`;
  await plantText(page, p, text);
  await open(page, p, 1500);
  await page.evaluate(() => document.activeElement?.blur?.());
}
export const bytes = (page) => page.evaluate(() => { const d = window.marxy.handle.openDocument(); return d ? new TextDecoder().decode(d.buffer.bytes) : null; });
export const ver = (page) => page.evaluate(() => window.marxy.handle.document().snapshot().version);
// select block starting at byte offset of `needle` in text
export async function sel(page, text, needle, nth = 0) {
  let at = -1; for (let i = 0; i <= nth; i++) at = text.indexOf(needle, at + 1);
  const b = enc.encode(text.slice(0, at)).length;
  await page.evaluate((b) => window.marxy.handle.selection.selectBlockAtByte(b), b);
  await page.waitForTimeout(150);
}
export async function menu(page) {
  await page.keyboard.press('Enter'); await page.waitForTimeout(250);
  return page.$$eval('.marxy-verb-menu-item .marxy-verb-menu-title', (e) => e.map((x) => x.textContent));
}
export async function pick(page, title) {
  const items = await page.$$('.marxy-verb-menu-item');
  for (const it of items) { if ((await it.$eval('.marxy-verb-menu-title', (e) => e.textContent)) === title) { await it.click(); await page.waitForTimeout(300); return true; } }
  return false;
}
export const show = (s) => JSON.stringify(s);
