const N = Number(process.env.LND_N || 6000);
const T = (p, ms=15000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('STALL'),ms))]);
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  let t=''; for (let i=0;i<N;i++){ t += (i%50===0?`## Section ${i/50}\n\n`:'') + `Paragraph ${i} ` + 'lorem ipsum dolor sit amet consectetur, with *emphasis*. '.repeat(1+(i%6)*2) + '\n\n'; }
  t += '## Last\n\nThe end.\n';
  await plantText(page, '/demo/big.md', t);
  await plantText(page, '/demo/small.md', '# small\n\nx\n');
  const buf = Buffer.from(t); const last = buf.indexOf('## Last\n'); const mid = buf.indexOf('## Section 60\n');
  console.log('last', last, 'len', buf.length);
  const st = () => page.evaluate(() => { const s=document.scrollingElement; const h=window.marxy.handle.sourceHarness(); return [h&&h.byteOffset, Math.round(s.scrollTop), s.scrollHeight - innerHeight - Math.round(s.scrollTop)]; });
  for (const [label, seq] of [['last-then-mid', [last, mid]], ['mid-then-last', [mid, last]], ['eof-then-mid', [buf.length-1, mid]]]) {
    await T(page.evaluate(() => window.marxy.handle.open('/demo/small.md')));
    await T(page.evaluate(() => window.marxy.handle.open('/demo/big.md')));
    await page.waitForTimeout(500);
    for (const x of seq) { page.evaluate(([p,x]) => window.marxy.handle.open(p,{at:x}), ['/demo/big.md', x]).catch(()=>{}); await page.waitForTimeout(40); }
    const rows=[]; for (let i=0;i<14;i++){ rows.push(JSON.stringify(await T(st()))); await page.waitForTimeout(600); }
    console.log(label, 'want', seq.at(-1), [...new Set(rows)].join(' | '));
  }
};
