const N = Number(process.env.LND_N || 7000);
const T = (p, ms=10000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('STALL'),ms))]);
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  let t = '';
  for (let i=0;i<N;i++){ t += `Paragraph ${i} ` + 'lorem ipsum dolor sit amet consectetur, with *emphasis* and more words. '.repeat(1+(i%6)*2) + '\n\n'; }
  await plantText(page, '/demo/big.md', t);
  await plantText(page, '/demo/small.md', '# small\n\nx\n');
  const pos = (n) => page.evaluate((n) => { const ps=[...document.querySelectorAll('#doc p')]; const e=ps.find(p=>p.textContent.startsWith('Paragraph '+n+' ')); return e ? Math.round(e.getBoundingClientRect().top) : null; }, n);
  const sample = async (label, n, ms=12000) => {
    const rows=[]; const t0=Date.now();
    while (Date.now()-t0<ms){ rows.push([Date.now()-t0, await T(pos(n)), await page.evaluate(()=>Math.round(document.scrollingElement.scrollTop))]); await page.waitForTimeout(200); }
    const c=[]; let last=''; for (const r of rows){const k=String(r[1]); if(k!==last){c.push(r.join(',')); last=k;}}
    console.log(label, 'P'+n, c.slice(0,25).join(' | '));
  };
  const fresh = async (wait) => { await T(page.evaluate(() => window.marxy.handle.open('/demo/small.md'))); await T(page.evaluate(() => window.marxy.handle.open('/demo/big.md'))); await page.waitForTimeout(wait); };
  // go to line
  for (const wait of [400, 8000]) {
    await fresh(wait);
    await page.keyboard.press('Control+k'); await page.waitForTimeout(300);
    await page.keyboard.type(':'+(2*4000+1)); await page.waitForTimeout(500); await page.keyboard.press('Enter');
    await sample('goto wait'+wait, 4000);
  }
  // find
  for (const wait of [400, 8000]) {
    await fresh(wait);
    await page.keyboard.press('Control+f'); await page.waitForTimeout(300);
    await page.keyboard.type('Paragraph 5000 '); await page.waitForTimeout(800); await page.keyboard.press('Enter');
    await sample('find wait'+wait, 5000);
  }
};
