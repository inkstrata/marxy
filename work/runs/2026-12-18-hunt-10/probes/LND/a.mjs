// two landings in a row while a big page mounts / typesets
const mk = (n) => { const out=[]; let bytes=0; for (let i=0;i<n;i++){ const s = (i%50===0?`## Section ${i/50}\n\n`:'') + `Paragraph ${i} `+ 'lorem ipsum dolor sit amet consectetur '.repeat(8) + `\n\n`; out.push(s);} return out.join(''); };
export default async ({ boot, shot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const text = mk(12000);
  await plantText(page, '/demo/big.md', text);
  const enc = new TextEncoder();
  const off = (needle) => Buffer.from(text).indexOf(needle);
  const A = off('## Section 40\n'), B = off('## Section 200\n'), C = off('## Section 100\n');
  console.log('A,B,C', A, B, C, 'bytes', Buffer.byteLength(text));
  const sample = async (label, ms=8000) => {
    const rows = [];
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      rows.push(await page.evaluate(() => { const h = window.marxy.handle.sourceHarness(); return [h?.byteOffset, Math.round(document.scrollingElement.scrollTop)]; }));
      await page.waitForTimeout(500);
    }
    console.log(label, JSON.stringify(rows.filter((r,i)=>i%2===0)));
  };
  // case 1: open with at=A, immediately open at=B
  await page.evaluate(([p,A,B]) => { const h = window.marxy.handle; h.open(p, {at:A}); h.open(p, {at:B}); }, ['/demo/big.md', A, B]);
  await sample('case1 want B='+B);
  // case 2: landOn twice while settled? at=C then A without wait
  await page.evaluate(([p,C,A]) => { const h = window.marxy.handle; h.open(p, {at:C}); h.open(p, {at:A}); }, ['/demo/big.md', C, A]);
  await sample('case2 want A='+A);
};
