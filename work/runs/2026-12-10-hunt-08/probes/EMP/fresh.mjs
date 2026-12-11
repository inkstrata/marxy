const cases = [['md','zero'],['json','zero'],['csv','zero'],['log','zero'],['pdf','zero'],['png','zero'],['zip','zero'],['sqlite','zero'],['mp3','zero'],['ttf','zero'],['docx','zero'],['xlsx','zero'],['ipynb','zero'],['mbox','zero'],['yaml','zero']];
export default async ({ boot, plantBytes, open, shot }) => {
  for (const [ext,v] of cases) {
    const page = await boot('plans/pg16-upgrade-plan.md');
    const path = `/demo/t-${v}.${ext}`;
    await plantBytes(page, path, Buffer.alloc(0));
    await open(page, path, 900);
    const t = await page.evaluate(() => (document.body.innerText).replace(/\s+/g,' ').slice(0,200));
    console.log(`${ext}: ${t}`);
    await shot(page, `f-${ext}`);
    await page.close?.();
  }
};
