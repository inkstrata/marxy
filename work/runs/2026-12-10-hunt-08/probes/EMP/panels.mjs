const cases = [['md',[]],['md',[10]],['md',[0xEF,0xBB,0xBF]],['csv',[]],['csv',[10]],['json',[]],['txt',[13,10]],['log',[]],['jsonl',[]]];
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const race=(p,ms=6000)=>Promise.race([p,new Promise(r=>setTimeout(()=>r('TIMEOUT'),ms))]);
  for (const [ext,b] of cases) {
    const path = `/demo/p-${b.length}-${b[0]??'x'}.${ext}`;
    await plantBytes(page, path, Buffer.from(b));
    await open(page, path, 700);
    for (const mode of ['Control+1','Control+3']) {
      await page.keyboard.press(mode); await page.waitForTimeout(200);
      for (let n=1;n<=9;n++) {
        page.errors.length=0;
        await page.keyboard.press('Alt+'+n); await page.waitForTimeout(250);
        const t = await race(page.evaluate(()=>{const e=document.querySelector('[data-marxy-drawer], aside, .marxy-drawer'); return (e?.innerText||'').replace(/\s+/g,' ').slice(0,160)}));
        if (page.errors.length||t==='TIMEOUT') console.log(`${ext}[${b}] ${mode} Alt+${n}: ERR ${page.errors.slice(0,2).join('|').slice(0,200)} ${t==='TIMEOUT'?'STALL':''}`);
        else if (/NaN|undefined|-1|Infinity/.test(t)) console.log(`${ext}[${b}] ${mode} Alt+${n}: ${t}`);
        if (n===3||n===7) console.log(`${ext}[${b}] ${mode} Alt+${n}: ${t}`);
      }
      page.errors.length=0;
      await page.keyboard.press('Control+f'); await page.keyboard.type('a'); await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Escape');
      if (page.errors.length) console.log(`${ext}[${b}] ${mode} find ERR ${page.errors[0].slice(0,200)}`);
    }
  }
  console.log('done');
};
