const cases = [['svg',[]],['pem',[]],['svg',[0xEF,0xBB,0xBF]],['png',[97]],['pem',[10]],['eml',[]],['svg',[10]]];
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [ext,b] of cases) {
    const path = `/demo/c-${b.length}-${b[0]??'x'}.${ext}`;
    await plantBytes(page, path, Buffer.from(b));
    await open(page, path, 800);
    const t = await page.evaluate(() => { const x=document.body.innerText; return x.slice(x.indexOf('Source')+6).replace(/\s+/g,' ').slice(0,700); });
    console.log(`${ext}[${b.join(',')}]: ${t}\n`);
  }
};
