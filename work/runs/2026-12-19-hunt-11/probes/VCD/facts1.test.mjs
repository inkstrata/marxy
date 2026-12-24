import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';
const test = (n, f) => nodeTest(n, { skip, timeout: 120_000 }, f);
after(() => closeHarness());
const FILES = {
  '/r/cr.txt': Buffer.from('one\rtwo\rthree\rfour\r'),
  '/r/crlf.txt': Buffer.from('one\r\ntwo\r\nthree\r\n'),
  '/r/u16.txt': Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('hello wide world\r\nline two\r\nline three\r\n', 'utf16le')]),
  '/r/sj.txt': Buffer.from([0x82,0xb1,0x82,0xf1,0x82,0xc9,0x82,0xbf,0x82,0xcd,0x0d,0x0a,0x82,0xb1,0x82,0xf1,0x0d,0x0a]),
  '/r/empty.txt': Buffer.alloc(0),
  '/r/mixed.md': Buffer.from('# A\r\ntext\nmore\rend'),
};
for (const f of Object.keys(FILES)) {
  test(f, async () => {
    await withFrame({ files: FILES, open: [f] }, async (page) => {
      await page.waitForTimeout(800);
      await showPanel(page, 'metadata');
      console.log('###', f, await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-body[data-marxy-left="metadata"]').innerText.replace(/\s+/g, ' ')));
    });
  });
}
