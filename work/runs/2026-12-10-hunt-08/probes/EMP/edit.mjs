const exts = ['md','txt','json','csv','log','yaml','ts','html','eml','diff'];
const V = { zero:[], bom:[0xEF,0xBB,0xBF], lf:[10], cr:[13], crlf:[13,10], one:[97] };
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const race = (p, ms=6000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('TIMEOUT'),ms))]);
  for (const ext of exts) for (const [v, b] of Object.entries(V)) {
    const path = `/demo/s-${v}.${ext}`;
    page.errors.length = 0;
    await plantBytes(page, path, Buffer.from(b));
    await race(open(page, path, 500));
    await page.keyboard.press('Control+3');
    await page.waitForTimeout(300);
    await page.keyboard.type('Z');
    await page.keyboard.press('Control+s');
    await page.waitForTimeout(400);
    const got = await race(page.evaluate(async p => Array.from(await window.marxy.shell.peekFile(p)), path));
    const want = [...b, 90];
    const ok = JSON.stringify(got)===JSON.stringify(want);
    const title = await page.title();
    if (!ok || page.errors.length) console.log(`${ext}/${v}: got ${JSON.stringify(got)} want ${JSON.stringify(want)} title=${title} err=${page.errors.slice(0,2).join('|').slice(0,200)}`);
  }
  console.log('done');
};
