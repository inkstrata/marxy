const N = Number(process.env.LND_N || 6000);
const T = (p, ms=10000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('STALL'),ms))]);
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  let t = '# Top\n\nSee the note[^a] and the [anchor](#sec-9).\n\n';
  for (let i=0;i<N;i++){ t += (i%100===0?`## Sec ${i/100}\n\n`:'') + `Paragraph ${i} ` + 'lorem ipsum dolor sit amet consectetur, with *emphasis*. '.repeat(1+(i%5)*2) + '\n\n'; }
  t += '\n[^a]: The footnote text at the very end.\n';
  await plantText(page, '/demo/big.md', t);
  await plantText(page, '/demo/small.md', '# small\n\nx\n');
  console.log('MB', Buffer.byteLength(t)/1048576);
  const state = () => page.evaluate(() => { const d=document.querySelector('#doc'); const fn=[...d.querySelectorAll('[id*=fn],[id*=note]')].map(e=>e.id).slice(0,4); const refs=[...d.querySelectorAll('a[href^="#"]')].map(a=>a.getAttribute('href')); const h=window.marxy.handle.sourceHarness(); return {fn, refs, byte:h&&h.byteOffset, top:Math.round(document.scrollingElement.scrollTop), kids:d.childElementCount}; });
  await T(page.evaluate(() => window.marxy.handle.open('/demo/big.md')));
  console.log(JSON.stringify(await T(state())));
  await page.waitForTimeout(6000);
  console.log(JSON.stringify(await T(state())));
};
