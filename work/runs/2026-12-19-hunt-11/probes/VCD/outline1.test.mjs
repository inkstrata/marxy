import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';
const test = (n, f) => nodeTest(n, { skip, timeout: 120_000 }, f);
after(() => closeHarness());
const u16 = (s, be) => { const b = Buffer.from(s, 'utf16le'); if (be) b.swap16(); return Buffer.concat([Buffer.from(be ? [0xfe, 0xff] : [0xff, 0xfe]), b]); };
const sj = Buffer.from([0x23,0x20,0x82,0xb1,0x82,0xf1,0x82,0xc9,0x82,0xbf,0x82,0xcd,0x0d,0x0a,0x0d,0x0a,0x70,0x6f,0x65,0x6d,0x0d,0x0a,0x23,0x23,0x20,0x82,0xb1,0x82,0xf1,0x0d,0x0a]);
const FILES = {
  '/r/cr.md': Buffer.from('# One\rtext here\r\r## Two\rmore\r\r### Three\rend\r'),
  '/r/u16.md': u16('# One\r\n\r\ntext\r\n\r\n## Two\r\n\r\nmore\r\n', false),
  '/r/u16be.md': u16('# One\n\ntext\n\n## Two\n\nmore\n', true),
  '/r/sj.md': sj,
  '/r/l1.md': Buffer.from('# caf\xe9\n\ntext\n\n## na\xefve\n', 'latin1'),
  '/r/u16cr.md': u16('# One\r\rtext\r\r## Two\r', false),
};
for (const f of Object.keys(FILES)) {
  test(f, async () => {
    await withFrame({ files: FILES, open: [f] }, async (page) => {
      await page.waitForTimeout(800);
      for (const p of ['outline']) {
        await showPanel(page, p);
        console.log('###', f, p, await page.evaluate((p) => document.querySelector(`.marxy-drawer .marxy-l-body[data-marxy-left="${p}"]`).innerText.replace(/\s+/g, ' ').slice(0, 500), p));
      }
      console.log('### page', f, await page.evaluate(() => (document.querySelector('.marxy-pane, main')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 300)));
    });
  });
}
