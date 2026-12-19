const N = Number(process.env.LND_N || 6000);
const T = (p, ms=10000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('STALL'),ms))]);
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  let t = '# Top\n\nSee the note[^a] and the [anchor](#sec-9).\n\n';
  for (let i=0;i<N;i++){ t += (i%100===0?`## Sec ${i/100}\n\n`:'') + `Paragraph ${i} ` + 'lorem ipsum dolor sit amet consectetur, with *emphasis*. '.repeat(1+(i%5)*2) + '\n\n'; }
  t += '\n[^a]: The footnote text at the very end.\n';
  await plantText(page, '/demo/big.md', t);
  await plantText(page, '/demo/small.md', '# small\n\nx\n');
  const pos = (sel) => page.evaluate((sel) => { const e=document.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().top) : null; }, sel);
  const run = async (label, wait, sel, id) => {
    await T(page.evaluate(() => window.marxy.handle.open('/demo/small.md')));
    await T(page.evaluate(() => window.marxy.handle.open('/demo/big.md')));
    await page.waitForTimeout(wait);
    await page.evaluate(() => { document.scrollingElement.scrollTop = 0; });
    await page.click(`#doc a[href="${id}"]`, { timeout: 5000 }).catch(e=>console.log('click fail', String(e).slice(0,100)));
    const rows=[]; const t0=Date.now();
    while (Date.now()-t0<12000){ rows.push([Date.now()-t0, await T(pos(sel)), await page.evaluate(()=>Math.round(document.scrollingElement.scrollTop))]); await page.waitForTimeout(250); }
    const c=[]; let last=''; for (const r of rows){const k=r.slice(1).join(','); if(k!==last){c.push(r.join(',')); last=k;}}
    console.log(label, 'want ~360', c.join(' | '));
  };
  await run('fn-late', 7000, '#marxy-fn-1', '#marxy-fn-1');
  await run('sec-late', 7000, '#sec-9', '#sec-9');
  await run('fn-early', 300, '#marxy-fn-1', '#marxy-fn-1');
  await run('sec-early', 300, '#sec-9', '#sec-9');
};
