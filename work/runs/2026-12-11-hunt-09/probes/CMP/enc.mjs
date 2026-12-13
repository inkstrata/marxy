const u16 = (s) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')]);
const race = (p, ms, name) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL ' + name)), ms))]);
export default async ({ boot, open, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantBytes(page, '/demo/a16.txt', u16('one\r\ntwo\r\nthree\r\n'));
  await plantBytes(page, '/demo/b16.txt', u16('one\r\nTWO\r\nthree\r\n'));
  await plantText(page, '/demo/c8.txt', 'one\r\ntwo\r\nthree\r\n');
  await open(page, '/demo/a16.txt');
  await page.waitForTimeout(500);
  console.log('A:', JSON.stringify((await page.evaluate(() => document.body.innerText)).slice(0, 200)));
  await page.keyboard.press('Control+k');
  await page.keyboard.type('~b16');
  await page.waitForTimeout(700);
  console.log('LINE:', JSON.stringify((await page.evaluate(() => document.body.innerText)).slice(0, 400)));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  console.log('PAGE:', JSON.stringify((await page.evaluate(() => document.body.innerText)).slice(0, 1500)));
};
