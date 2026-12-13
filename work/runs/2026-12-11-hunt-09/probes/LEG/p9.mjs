const u16 = (s) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = 0xff; b[1] = 0xfe; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2+i*2] = c&255; b[3+i*2] = c>>8; } return b; };
const JA = [0x93,0xFA,0x96,0x7B,0x8C,0xEA];
const sj = (...parts) => Buffer.concat(parts.map(p => typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p)));
export default async ({ boot, shot, open, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/sx/u8.md', '# U8\n\nthe zebrafish line\ncaf\u00e9 au lait\n\u65e5\u672c\u8a9e\n');
  await plantBytes(page, '/demo/sx/u16.md', u16('# U16\n\nthe zebrafish line\ncaf\u00e9 au lait\n\u65e5\u672c\u8a9e\n'));
  await plantBytes(page, '/demo/sx/sj.txt', sj('# SJ\n\nthe zebrafish line ', JA, ' ', JA, ' ', JA, ' more ', JA, '\n'));
  await plantBytes(page, '/demo/sx/lat.txt', sj('# LAT\n\nthe zebrafish line\ncaf\xe9 au lait r\xe9sum\xe9 na\xefve\n'));
  await page.evaluate(() => window.marxy.handle.index.applyEvents(['u8.md','u16.md','sj.txt','lat.txt'].map(n=>({kind:'created',path:'/demo/sx/'+n}))));
  await page.waitForTimeout(2500);
  await open(page, '/demo/plans/pg16-upgrade-plan.md');
  for (const q of ['zebrafish', 'café', '日本語']) {
    await page.evaluate((q) => window.marxy.handle.frame().left.show('search', { q, scope: 'grep' }), q);
    await page.waitForTimeout(3500);
    const r = await page.evaluate(() => ({ head: document.querySelector('.marxy-drawer .marxy-l-body .marxy-l-sec span')?.textContent, groups: [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row^="g:"]')].map(e => e.dataset.marxyLeftRow).filter(x => x.includes('/sx/')) }));
    console.log(q, JSON.stringify(r));
    await shot(page, 'q-' + q.length);
  }
};
