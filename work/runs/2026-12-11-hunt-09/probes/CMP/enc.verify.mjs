// Own variant: open the UTF-16 file, compare against the closed Windows-1252 file (other direction), then the same pair with both open.
const dump = async (page, tag) => {
  const t = await page.evaluate(() => document.body.innerText);
  const i = t.indexOf('The comparison you');
  console.log(tag, JSON.stringify(t.slice(i, i + 700)));
};
export default async ({ boot }) => {
  const page = await boot('encodings/tide-notes-utf16.txt');
  await page.waitForTimeout(500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('~harbourmaster');
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2000);
  await dump(page, 'CLOSED-OTHER');
};
