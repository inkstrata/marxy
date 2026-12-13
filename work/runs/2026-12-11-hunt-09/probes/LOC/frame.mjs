// Drives Source's bottom bar over files in several encodings, before and after one typed edit.
const u16 = (s, be) => { const b = Buffer.from(s, 'utf16le'); if (be) b.swap16(); return Buffer.concat([Buffer.from(be ? [0xfe, 0xff] : [0xff, 0xfe]), b]); };
const cases = {
  'u8crlf.txt': Buffer.from('ab\r\n\tcd😀e\r\nlast', 'utf8'),
  'u8bom.txt': Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('é\nx\n\n', 'utf8')]),
  'cr.txt': Buffer.from('a\rb\rc\r', 'utf8'),
  'u16.txt': u16('héllo\r\nwörld😀x\r\nend', false),
  'latin1.txt': Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0a, 0x6e, 0xe9, 0xe9, 0x0a, 0x7a]),
};
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const read = async () => page.evaluate(() => {
    const r = document.querySelector('.marxy-source-readout')?.textContent;
    const f = (n) => document.querySelector(`[data-marxy-fact="${n}"]`)?.textContent;
    return { r, size: f('size'), lines: f('lines'), enc: f('encoding'), eol: f('endings') };
  });
  const race = (p, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('stall ' + what)), 10000))]);
  for (const [name, bytes] of Object.entries(cases)) {
    await plantBytes(page, '/demo/' + name, bytes);
    await open(page, '/demo/' + name);
    await race(page.keyboard.press('Control+3'), 'mode');
    await page.waitForTimeout(500);
    const out = { name, fileBytes: bytes.length };
    await page.keyboard.press('Control+Home'); await page.waitForTimeout(150);
    out.start = await read();
    await page.keyboard.press('Control+End'); await page.waitForTimeout(150);
    out.end = await read();
    await page.keyboard.press('Control+Home'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('End'); await page.waitForTimeout(150);
    out.l2end = await read();
    await page.keyboard.type('é😀'); await page.waitForTimeout(500);
    out.afterEditL2 = await read();
    await page.keyboard.press('Control+End'); await page.waitForTimeout(150);
    out.afterEditEnd = await read();
    console.log(JSON.stringify(out));
    await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');
  }
};
