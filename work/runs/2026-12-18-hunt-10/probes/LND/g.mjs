const N = Number(process.env.LND_N || 8000);
const T = (p, ms=15000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('STALL'),ms))]);
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  let t = '';
  for (let i=0;i<N;i++){ t += (i%50===0?`## Section ${i/50}\n\n`:'') + `Paragraph ${i} ` + 'lorem ipsum dolor sit amet consectetur, with *emphasis* and more words. '.repeat(1+(i%6)*2) + '\n\n'; }
  await plantText(page, '/demo/big.md', t);
  await plantText(page, '/demo/small.md', '# small\n\nx\n');
  const buf = Buffer.from(t);
  const off = (n) => buf.indexOf(`## Section ${n}\n`);
  const open = (p, at) => T(page.evaluate(([p,at]) => window.marxy.handle.open(p, at===undefined?undefined:{at}), [p,at]));
  const where = () => page.evaluate(() => { const h=window.marxy.handle.sourceHarness(); return [window.marxy.handle.currentPath(), h&&h.byteOffset, Math.round(document.scrollingElement.scrollTop)]; });
  const stable = async () => { let a; for (let i=0;i<20;i++){ await page.waitForTimeout(400); const b=JSON.stringify(await T(where())); if (b===a) return b; a=b; } return a; };
  // establish a stored place at section 100
  await open('/demo/big.md', off(100));
  await page.waitForTimeout(1500);
  await open('/demo/small.md');
  await page.waitForTimeout(500);
  console.log('want', off(100));
  for (const gap of [0, 60, 250, 800]) {
    // reopen big: should land on the stored place; leave before it settled
    page.evaluate(() => window.marxy.handle.open('/demo/big.md')).catch(()=>{});
    await page.waitForTimeout(gap);
    await open('/demo/small.md');
    await page.waitForTimeout(400);
    await open('/demo/big.md');
    console.log('gap', gap, 'after reopen', await stable());
    await open('/demo/small.md');
    await page.waitForTimeout(400);
  }
};
