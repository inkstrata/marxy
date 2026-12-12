const cases = [['md','zero'],['md','lf'],['txt','zero'],['csv','zero'],['csv','lf'],['tsv','zero'],['json','zero'],['jsonl','lf'],['log','zero'],['log','lf'],['diff','zero'],['ipynb','zero'],['eml','zero'],['eml','lf'],['mbox','zero'],['ics','zero'],['sqlite','zero'],['zip','zero'],['tar','zero'],['gz','zero'],['pdf','zero'],['png','zero'],['svg','zero'],['mp3','zero'],['mp4','zero'],['ttf','zero'],['xlsx','zero'],['docx','zero'],['pptx','zero'],['epub','zero'],['pem','zero'],['html','zero'],['srt','zero'],['yaml','zero'],['env','zero']];
const B = { zero:[], lf:[10] };
export default async ({ boot, plantBytes, open, shot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [ext,v] of cases) {
    const path = `/demo/t-${v}.${ext}`;
    await plantBytes(page, path, Buffer.from(B[v]));
    await open(page, path, 700);
    const t = await page.evaluate(() => { const m=document.querySelector('[data-marxy-pane], main, #app'); return (m?.innerText||document.body.innerText).replace(/\s+/g,' ').slice(0,230); });
    console.log(`${ext}/${v}: ${t}`);
  }
};
