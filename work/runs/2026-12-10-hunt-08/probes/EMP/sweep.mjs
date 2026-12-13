const exts = ['md','txt','json','jsonl','csv','tsv','log','diff','patch','ipynb','eml','mbox','ics','vcf','xml','html','svg','yaml','toml','ini','ts','py','sql','sqlite','zip','tar','gz','pdf','png','jpg','gif','mp3','wav','mp4','ttf','woff2','xlsx','docx','pptx','epub','pem','srt','env','har'];
const variants = {
  zero: Buffer.alloc(0), bom: Buffer.from([0xEF,0xBB,0xBF]), lf: Buffer.from('\n'), cr: Buffer.from('\r'), crlf: Buffer.from('\r\n'), one: Buffer.from('a'), brace: Buffer.from('{'),
};
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const race = (p, ms=8000) => Promise.race([p, new Promise(r=>setTimeout(()=>r('TIMEOUT'),ms))]);
  for (const ext of exts) for (const [v, bytes] of Object.entries(variants)) {
    const path = `/demo/e-${v}.${ext}`;
    page.errors.length = 0;
    await plantBytes(page, path, bytes);
    const r = await race(open(page, path, 500));
    const txt = await race(page.evaluate(() => (document.body.innerText||'').replace(/\s+/g,' ').slice(0,0)+ (document.querySelector('[data-marxy-pane], main')?.innerText||'').replace(/\s+/g,' ').slice(0,100)));
    if (r==='TIMEOUT'||txt==='TIMEOUT'||page.errors.length) console.log(`${ext}/${v}:`, r==='TIMEOUT'||txt==='TIMEOUT'?'STALL':'', page.errors.slice(0,2).join(' | ').slice(0,300));
    if (txt==='TIMEOUT') break;
  }
  console.log('done');
};
