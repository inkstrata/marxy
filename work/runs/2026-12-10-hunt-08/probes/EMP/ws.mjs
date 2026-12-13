export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  let i=0;
  for (const ext of ['md','log','ipynb','diff','html','eml','yaml','toml','xml','ts','json']) for (const s of ['\n','   ']) {
    const path = `/demo/w${i++}.${ext}`;
    page.errors.length=0;
    await plantBytes(page, path, Buffer.from(s));
    await open(page, path, 600);
    const t = await page.evaluate(()=>{const a=document.querySelector('.marxy-article'); const x=document.body.innerText; return (a?a.innerText:'(no article) '+x.slice(x.indexOf('Source')+6,x.indexOf('Source')+110)).replace(/\s+/g,' ').slice(0,140)+' | h='+(a?Math.round(a.getBoundingClientRect().height):'')});
    console.log(`${ext} ${JSON.stringify(s)}: ${t} ${page.errors.length?'ERR '+page.errors[0].slice(0,120):''}`);
  }
};
