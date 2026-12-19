import { zip } from './lib.mjs';
const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082','hex');
const files = {
  'a.png': Buffer.from('hello there\n'),
  'b.txt': png,
  'empty.png': Buffer.alloc(0),
  'empty.bin': Buffer.alloc(0),
  'empty.txt': Buffer.alloc(0),
  'u16.dat': Buffer.concat([Buffer.from([0xff,0xfe]), Buffer.from('hello wide world\r\nline two\r\n','utf16le')]),
  'x.dat': Buffer.from([0,1,2,3,4,5,6,7,8,0,0,0,200,201]),
  'doc.docx': zip([{name:'a.txt',data:'x'}]),
  'c.jpg': png,
  'sj.txt': Buffer.from([0x82,0xb1,0x82,0xf1,0x82,0xc9,0x82,0xbf,0x82,0xcd,0x0d,0x0a]),
  'z.zip': png,
  'notes.pdf': Buffer.from('just some text\n'),
};
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [n, b] of Object.entries(files)) {
    await plantBytes(page, '/demo/' + n, b); await open(page, '/demo/' + n, 1200);
    const t = await page.evaluate(() => [...document.querySelectorAll('.marxy-card, [class*=card]')].map(e=>e.innerText).filter(x=>x.length<600).join(' || ').replace(/\n+/g,' / ').slice(0,900));
    console.log('###', n, '=>', t);
  }
};
