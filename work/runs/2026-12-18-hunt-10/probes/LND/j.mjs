const N = Number(process.env.LND_N || 7000);
const T = (p, ms=15000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('STALL'),ms))]);
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const errs=[]; page.on('pageerror', e=>errs.push(String(e).slice(0,200))); page.on('console', m=>{ if (m.type()==='error'||m.type()==='warning') errs.push(m.type()+': '+m.text().slice(0,200)); });
  let t=''; for (let i=0;i<N;i++){ t += (i%50===0?`## Section ${i/50}\n\n`:'') + `Paragraph ${i} ` + 'lorem ipsum dolor sit amet consectetur, with *emphasis*. '.repeat(1+(i%6)*2) + '\n\n'; }
  await plantText(page, '/demo/big.md', t);
  await plantText(page, '/demo/small.md', '# small\n\nx\n');
  const buf = Buffer.from(t); const off = (n) => buf.indexOf(`## Section ${n}\n`);
  for (const gap of [0, 100, 400, 1500]) {
    // start landing deep into big, leave to small at various moments
    page.evaluate(([p,x]) => window.marxy.handle.open(p,{at:x}), ['/demo/big.md', off(100)]).catch(()=>{});
    await page.waitForTimeout(gap);
    await T(page.evaluate(() => window.marxy.handle.open('/demo/small.md')));
    // sample main thread responsiveness and what the article holds, over 6s
    let long=0; const rows=[];
    for (let i=0;i<10;i++){ const t0=Date.now(); const r = await T(page.evaluate(() => [document.querySelector('#doc').childElementCount, document.querySelector('#doc').textContent.slice(0,12), window.marxy.handle.debugCounts()])); long=Math.max(long,Date.now()-t0); rows.push(JSON.stringify(r)); await page.waitForTimeout(600); }
    console.log('gap',gap,'maxEval',long, [...new Set(rows)].join(' | '));
  }
  console.log('errors', errs.length, errs.slice(0,5));
};
