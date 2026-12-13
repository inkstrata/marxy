const md = '# Tide notes\n\nThe harbour opens at six and the pilot boat leaves at seven. Take the north channel.\n\n## Tables\n\nSee the chart for details of the tide.\n';
const u16 = (s) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = 0xff; b[1] = 0xfe; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2+i*2] = c&255; b[3+i*2] = c>>8; } return b; };
const JA = [0x93,0xFA,0x96,0x7B,0x8C,0xEA];
const sj = (...parts) => Buffer.concat(parts.map(p => typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p)));
export default async ({ boot, shot, open, plantBytes }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantBytes(page, '/demo/pv/tideutf16.md', u16(md));
  await plantBytes(page, '/demo/pv/tidesjis.md', sj('# ', JA, ' tide notes\n\nThe harbour opens at six and ', JA, ' ', JA, ' ', JA, ' the pilot boat.\n\n## ', JA, '\n\ntext\n'));
  await page.evaluate(() => window.marxy.handle.index.applyEvents(['tideutf16.md','tidesjis.md'].map(n=>({kind:'created',path:'/demo/pv/'+n}))));
  await page.waitForTimeout(2500);
  await page.keyboard.press('Control+k');
  for (const q of ['tideutf16', 'tidesjis']) {
    await page.keyboard.press('Control+a'); await page.keyboard.type(q);
    await page.waitForTimeout(1200);
    await shot(page, 'pv-' + q);
  }
};
