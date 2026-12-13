const cases = [['json',[]],['csv',[]],['csv',[10]],['jsonl',[]],['log',[]],['txt',[]],['yaml',[]],['md',[]]];
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [ext,b] of cases) {
    const path = `/demo/m-${b.length}.${ext}`;
    await plantBytes(page, path, Buffer.from(b));
    await open(page, path, 700);
    await page.keyboard.press('Alt+2'); await page.waitForTimeout(400);
    const t = await page.evaluate(()=>{const x=document.body.innerText.replace(/\s+/g,' '); return x.slice(x.indexOf('Metadata'), x.indexOf('Metadata')+900)});
    console.log(`${ext}[${b}]: ${t}\n`);
  }
};
