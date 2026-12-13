const u16be = (s) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = 0xfe; b[1] = 0xff; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2+i*2] = c>>8; b[3+i*2] = c&255; } return b; };
export default async ({ boot, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const md = '# Ostrich ledger\n\nA paragraph about the quokka.\n\nSecond paragraph.\n';
  await plantText(page, '/demo/v/ctl.md', md);
  await plantBytes(page, '/demo/v/be16.md', u16be(md));
  await page.evaluate(() => window.marxy.handle.index.applyEvents(['ctl','be16'].map(n=>({kind:'created',path:'/demo/v/'+n+'.md'}))));
  await page.waitForTimeout(2500);
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(500);
  for (const q of ['ctl', 'be16']) {
    await page.keyboard.press('Control+a'); await page.keyboard.type(q);
    await page.waitForTimeout(1500);
    console.log('LEG-04', q, JSON.stringify(await page.evaluate(() => { const els = [...document.querySelectorAll('[class*="palette"]')]; const t = els.map(e => e.innerText).sort((a,b)=>b.length-a.length)[0]; return (t||'none').slice(0, 400); })));
  }
};
