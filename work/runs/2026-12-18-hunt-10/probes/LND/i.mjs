const N = Number(process.env.LND_N || 5000);
const T = (p, ms=15000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('STALL'),ms))]);
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  let t=''; for (let i=0;i<N;i++){ t += (i%50===0?`## Section ${i/50}\n\n`:'') + `Paragraph ${i} ` + 'lorem ipsum dolor sit amet consectetur, with *emphasis*. '.repeat(1+(i%6)*2) + '\n\n'; }
  await plantText(page, '/demo/big.md', t);
  await plantText(page, '/demo/small.md', '# small\n\nx\n');
  const buf = Buffer.from(t); const off = (n) => buf.indexOf(`## Section ${n}\n`);
  const state = () => page.evaluate(() => { const h=window.marxy.handle; const sel=h.selection.state?.(); const els=[...document.querySelectorAll('#doc h2')]; const line=innerHeight*0.4; let best=null,bd=1e9; for(const e of els){const d=Math.abs(e.getBoundingClientRect().top-line); if(d<bd){bd=d;best=e;}} const cur=getSelection(); const anchor=cur&&cur.anchorNode? (cur.anchorNode.parentElement?.closest('[data-marxy-s]')?.dataset.marxyS ?? null):null; return {heading: best&&+best.dataset.marxyS, dist:Math.round(bd), cursor: anchor, ready: h.selection.cursorReady()}; });
  for (const [a,b,gap] of [[20,60,0],[20,60,30],[20,60,300]]) {
    await T(page.evaluate(() => window.marxy.handle.open('/demo/small.md')));
    await T(page.evaluate(() => window.marxy.handle.open('/demo/big.md')));
    await page.waitForTimeout(3000);
    page.evaluate(async ([p,x]) => { const h=window.marxy.handle; await h.open(p,{at:x}); if (h.panes().focused.path()===p && h.selection.cursorReady()) h.selection.cursorAt(x); }, ['/demo/big.md', off(a)]);
    await page.waitForTimeout(gap);
    await T(page.evaluate(async ([p,x]) => { const h=window.marxy.handle; await h.open(p,{at:x}); if (h.panes().focused.path()===p && h.selection.cursorReady()) h.selection.cursorAt(x); }, ['/demo/big.md', off(b)]));
    await page.waitForTimeout(2500);
    console.log('a',off(a),'b',off(b),'gap',gap, JSON.stringify(await T(state())));
  }
};
