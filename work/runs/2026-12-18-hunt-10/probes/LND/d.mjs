const N = Number(process.env.LND_N || 1500);
const mk = (n) => { const out=[]; for (let i=0;i<n;i++){
  out.push(i%25===0?`## Section ${i/25}\n\n`:'');
  out.push(`Paragraph ${i} ` + 'lorem ipsum dolor sit amet consectetur adipiscing elit, `code` and **bold** and $x^2$ text. '.repeat(1+(i%7)*3) + '\n\n');
  if (i%3===0) out.push('- item one with words that wrap around the line a few times because it is long enough\n- item two\n  - nested item\n- item three\n\n');
  if (i%5===0) out.push('| a | b | c |\n|---|---|---|\n' + '| 1 | two words | 3 |\n'.repeat(1+i%6) + '\n');
  if (i%4===0) out.push('```js\n' + 'const x = 1; // line\n'.repeat(1+i%30) + '```\n\n');
  if (i%6===0) out.push('> quote ' + 'text '.repeat(40) + '\n\n');
}
return out.join(''); };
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
    return [h&&h.byteOffset, best ? +best.dataset.marxyS : null, best ? Math.round(best.getBoundingClientRect().top) : null];
  });
  const run = async (label, steps) => {
    await T(page.evaluate(() => window.marxy.handle.open('/demo/small.md')));
    await T(page.evaluate(() => window.marxy.handle.open('/demo/big.md')));
    await page.waitForTimeout(2500);
    for (const [n, gap] of steps) {
      page.evaluate(([p,a]) => window.marxy.handle.open(p, {at:a}), ['/demo/big.md', off(n)]).catch(e=>console.log('err', String(e).slice(0,200)));
      await page.waitForTimeout(gap);
    }
    const rows=[]; const t0=Date.now();
    while (Date.now()-t0 < 14000) { rows.push([Date.now()-t0, ...(await T(probe()))]); await page.waitForTimeout(150); }
    const compact=[]; let last='';
    for (const r of rows){ const k=r.slice(1).join(','); if (k!==last){compact.push(r.join(',')); last=k;} }
    console.log(label, 'want', off(steps.at(-1)[0]), '\n ', compact.join(' | '));
  };
  await run('g0', [[30,0],[55,0]]);
  await run('g100', [[10,100],[44,100]]);
  await run('g500', [[20,500],[58,500],[5,0]]);
};
