const N = Number(process.env.LND_N || 6000);
const T = (p, ms=15000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('STALL'),ms))]);
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const mk = (tag) => { let t=''; for (let i=0;i<N;i++){ t += (i%50===0?`## ${tag} ${i/50}\n\n`:'') + `Paragraph ${i} ` + 'lorem ipsum dolor sit amet consectetur, with *emphasis*. '.repeat(1+(i%6)*2) + '\n\n'; } return t; };
  const A = mk('A'), B = mk('B');
  await plantText(page, '/demo/a.md', A); await plantText(page, '/demo/b.md', B);
  const offA = Buffer.from(A).indexOf('## A 60\n'), offB = Buffer.from(B).indexOf('## B 90\n');
  const open = (p, at) => T(page.evaluate(([p,at]) => window.marxy.handle.open(p, at===undefined?undefined:{at}), [p,at]));
  const where = () => page.evaluate(() => { const h=window.marxy.handle.sourceHarness(); return [window.marxy.handle.currentPath(), h&&h.byteOffset, Math.round(document.scrollingElement.scrollTop)]; });
  const stable = async () => { let a; for (let i=0;i<25;i++){ await page.waitForTimeout(400); const b=JSON.stringify(await T(where())); if (b===a) return b; a=b; } return a; };
  await open('/demo/a.md', offA); await page.waitForTimeout(2500);
  await open('/demo/b.md', offB); await page.waitForTimeout(2500);
  console.log('wantA', offA, 'wantB', offB);
  for (let r=0;r<3;r++){
    await open('/demo/a.md'); console.log('round', r, 'A', await stable());
    await open('/demo/b.md'); console.log('round', r, 'B', await stable());
  }
};
