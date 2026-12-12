const md = '# Quarterly Notes\n\nSome text here about the plan.\n\n## Risk zebra\n\nA risk paragraph.\n\n## Next step\n\nDo it.\n';
const u16 = (s, be) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = be ? 0xfe : 0xff; b[1] = be ? 0xff : 0xfe; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (be) { b[2+i*2] = c>>8; b[3+i*2] = c&255; } else { b[2+i*2] = c&255; b[3+i*2] = c>>8; } } return b; };
const sj = (...parts) => Buffer.concat(parts.map(p => typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p)));
const JA = [0x93,0xFA,0x96,0x7B,0x8C,0xEA]; // 日本語
const MI = [0x8C,0xA9,0x8F,0x6F,0x82,0xB5]; // 見出し
export default async ({ boot, shot, open, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantBytes(page, '/demo/enc/b16.md', u16(md, false));
  await plantBytes(page, '/demo/enc/b16be.md', u16(md.replace('Quarterly Notes','Quarterly Beta'), true));
  await plantBytes(page, '/demo/enc/bsj.md', sj('# ', JA, ' notes\n\nbody ', JA, ' ', MI, ' ', JA, ' ', MI, ' ', JA, '\n\n## ', MI, ' sectionx\n\ntext ', MI, ' ', JA, ' ', MI, ' ', JA, '\n'));
  await plantBytes(page, '/demo/enc/blat.md', sj('# Caf\xe9 r\xe9sum\xe9 title\n\nbody caf\xe9 r\xe9sum\xe9 na\xefve\n\n## D\xe9j\xe0 vu section\n\ntext\n'));
  await page.evaluate(() => window.marxy.handle.index.applyEvents(['b16','b16be','blat','bsj'].map(n=>({kind:'created',path:'/demo/enc/'+n+'.md'}))));
  await page.waitForTimeout(4000);
  console.log(JSON.stringify(await page.evaluate(async()=>({roots:window.marxy.handle.index.roots(),n:window.marxy.handle.index.entries().length,dir:(await window.marxy.shell.readDir("/demo/enc")).map(x=>x.path)}))));
  const rows = await page.evaluate(() => window.marxy.handle.index.entries().filter(e => e.path.includes('/enc/b')).map(e => ({ p: e.path, title: e.title, kind: e.kind, rk: e.readerKind, size: e.size, h: e.headings.map(h => h.text) })));
  console.log(JSON.stringify(rows, null, 1));
};
