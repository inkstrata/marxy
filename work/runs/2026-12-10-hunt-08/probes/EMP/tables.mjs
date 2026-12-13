const S = ['\n','\r\n','\r',' ','\n\n','\uFEFF\n'];
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  let i=0;
  for (const ext of ['csv','tsv']) for (const s of S) {
    const path = `/demo/t${i++}.${ext}`;
    page.errors.length=0;
    await plantBytes(page, path, Buffer.from(s));
    await open(page, path, 600);
    const t = await page.evaluate(()=>{const a=document.querySelector('.marxy-article'); return (a?.innerText||'(none)').replace(/\s+/g,' ').slice(0,200)+' | h='+(a?a.getBoundingClientRect().height:'')+' empty='+(a?.hasAttribute('data-marxy-empty'))});
    console.log(`${ext} ${JSON.stringify(s)}: ${t} ${page.errors.length?'ERR '+page.errors[0].slice(0,150):''}`);
  }
};
