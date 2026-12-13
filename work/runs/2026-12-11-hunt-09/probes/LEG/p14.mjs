const log = Array.from({ length: 12 }, (_, i) => `2026-12-0${(i % 9) + 1}T10:0${i % 10}:00Z ${['INFO', 'WARN', 'ERROR'][i % 3]} worker-${i} request handled in ${i * 3}ms`).join('\n') + '\n';
const u16 = (s) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = 0xff; b[1] = 0xfe; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2+i*2] = c&255; b[3+i*2] = c>>8; } return b; };
const csv = 'name,city,age\nAnna,Oslo,31\nBo,Rome,42\nCy,Lima,27\n';
export default async ({ boot, shot, open, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/kd/a8.txt', log);
  await plantBytes(page, '/demo/kd/a16.txt', u16(log));
  await plantText(page, '/demo/kd/c8.txt', csv);
  await plantBytes(page, '/demo/kd/c16.txt', u16(csv));
  await page.evaluate(() => window.marxy.handle.index.applyEvents(['a8.txt','a16.txt','c8.txt','c16.txt'].map(n=>({kind:'created',path:'/demo/kd/'+n}))));
  await page.waitForTimeout(2500);
  console.log(JSON.stringify(await page.evaluate(() => window.marxy.handle.index.entries().filter(e => e.path.includes('/kd/')).map(e => [e.path.split('/').pop(), e.kind, e.readerKind]))));
  for (const n of ['a8','a16','c8','c16']) {
    await open(page, `/demo/kd/${n}.txt`);
    await page.evaluate(() => window.marxy.handle.frame().left.show('metadata'));
    await page.waitForTimeout(700);
    console.log(n, await page.evaluate(() => document.querySelector('.marxy-drawer')?.innerText?.slice(0, 160).replace(/\n+/g, ' | ')));
  }
};
