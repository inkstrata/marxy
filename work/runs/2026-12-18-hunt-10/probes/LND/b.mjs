const N = Number(process.env.LND_N || 8000);
const mk = (n) => { const out=[]; for (let i=0;i<n;i++){ out.push((i%50===0?`## Section ${i/50}\n\n`:'') + `Paragraph ${i} `+ 'lorem ipsum dolor sit amet consectetur, with *emphasis* and a [link](x.md) '.repeat(5) + `\n\n`);} return out.join(''); };
const T = (p, ms=10000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('STALL'),ms))]);
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const text = mk(N);
  await plantText(page, '/demo/big.md', text);
  await plantText(page, '/demo/small.md', '# small\n\nx\n');
  const buf = Buffer.from(text);
  console.log('MB', buf.length/1048576);
  const off = (n) => buf.indexOf(`## Section ${n}\n`);
  const probe = () => page.evaluate(() => {
    const h = window.marxy.handle.sourceHarness();
    const els = [...document.querySelectorAll('#doc h2[data-marxy-s]')];
    const line = innerHeight * 0.4;
    let best=null, bd=1e9; for (const e of els){ const r=e.getBoundingClientRect(); const d=Math.abs(r.top-line); if(d<bd){bd=d;best=e;} }
    return [h&&h.byteOffset, best ? +best.dataset.marxyS : null, best ? Math.round(best.getBoundingClientRect().top) : null, Math.round(document.scrollingElement.scrollTop)];
  });
  const run = async (label, steps) => {
    await T(page.evaluate(() => window.marxy.handle.open('/demo/small.md')));
    await page.waitForTimeout(800);
    for (const [n, gap] of steps) {
      page.evaluate(([p,a]) => window.marxy.handle.open(p, {at:a}), ['/demo/big.md', off(n)]).catch(e=>console.log('err', String(e).slice(0,200)));
      await page.waitForTimeout(gap);
    }
    const rows=[];
    for (let i=0;i<16;i++){ rows.push(await T(probe())); await page.waitForTimeout(600); }
    console.log(label, 'want', off(steps.at(-1)[0]), '\n ', rows.map(r=>JSON.stringify(r)).join(' '));
  };
  await run('g0', [[40,0],[120,0]]);
  await run('g50', [[40,50],[120,50]]);
  await run('g300', [[40,300],[120,300]]);
  await run('g1000', [[40,1000],[120,0],[80,0]]);
};
