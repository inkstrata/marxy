const u16 = (s) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')]);
const sj = Buffer.from([0x82,0xa0,0x0a,0x82,0xa2,0x0d,0x0a,0x82,0xa4,0x0a,0x61,0x0a,0x62]);
const cases = {
  'g1.txt': Buffer.concat([Buffer.from([0xef,0xbb,0xbf]), Buffer.from('l1😀\r\nl2\tx\r\n\r\nl4 é\r\nl5', 'utf8')]),
  'g2.txt': Buffer.from('l1\rl2\rl3\r\rl5\r', 'utf8'),
  'g3.txt': u16('l1😀\r\nl2\r\n\r\nl4\r\nl5\r\n\r\n'),
  'g4.txt': sj,
  'g5.txt': Buffer.from('l1\nl2\r\nl3\rl4\n\n\nl7\n\n', 'utf8'),
};
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const read = () => page.evaluate(() => ({ r: document.querySelector('.marxy-source-readout')?.textContent, lines: document.querySelector('[data-marxy-fact="lines"]')?.textContent }));
  for (const [name, bytes] of Object.entries(cases)) {
    await plantBytes(page, '/demo/' + name, bytes);
    await open(page, '/demo/' + name);
    await page.keyboard.press('Control+3'); await page.waitForTimeout(500);
    const res = [];
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      await page.keyboard.press('Control+k'); await page.waitForTimeout(250);
      await page.keyboard.type(':' + n); await page.waitForTimeout(350);
      await page.keyboard.press('Enter'); await page.waitForTimeout(500);
      const s = await read();
      res.push(n + '->' + s.r.replace(/ · byte.*/, ''));
    }
    console.log(name, (await read()).lines, res.join(' | '));
  }
};
