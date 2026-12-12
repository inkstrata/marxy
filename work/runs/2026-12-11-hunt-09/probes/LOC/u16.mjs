const u16 = (s) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')]);
const cases = { 'w.txt': u16('abc\r\ndef\r\nghi'), 'w2.txt': Buffer.from([0x82,0xa0,0x82,0xa2,0x0a,0x82,0xa4,0x0a,0x61]) };
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const read = () => page.evaluate(() => ({ r: document.querySelector('.marxy-source-readout')?.textContent, size: document.querySelector('[data-marxy-fact="size"]')?.textContent, enc: document.querySelector('[data-marxy-fact="encoding"]')?.textContent }));
  for (const [name, bytes] of Object.entries(cases)) {
    await plantBytes(page, '/demo/' + name, bytes);
    await open(page, '/demo/' + name);
    await page.keyboard.press('Control+3'); await page.waitForTimeout(500);
    await page.keyboard.press('Control+End'); await page.waitForTimeout(200);
    const before = await read();
    await page.keyboard.press('Control+Home'); await page.keyboard.type('XYZ'); await page.waitForTimeout(500);
    await page.keyboard.press('Control+End'); await page.waitForTimeout(200);
    console.log(name, 'fileBytes', bytes.length, 'before', JSON.stringify(before), 'afterTyping XYZ (3 chars)', JSON.stringify(await read()));
    await page.keyboard.press('Control+s'); await page.waitForTimeout(1000);
    await page.keyboard.press('Control+End'); await page.waitForTimeout(200);
    console.log('  after save', JSON.stringify(await read()), 'disk', await page.evaluate((p) => window.marxy.shell.readFile ? 'n/a' : 'n/a', '/demo/' + name));
  }
};
