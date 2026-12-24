import { zip, text } from './lib.mjs';
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  // VCD-01: two known files + one with no size said
  const z = zip([{name:'a.txt',data:'x'.repeat(5000)},{name:'c.png',data:'z'.repeat(3000)},{name:'b.txt',data:'y'.repeat(7000),satSize:true}]);
  await plantBytes(page,'/demo/v.zip',z); await open(page,'/demo/v.zip',1500);
  console.log('LEDE', (await text(page)).split('\n').filter(l=>/unpacked|not said/.test(l)).join(' | '));
  // VCD-03: 12 extensions, first biggest
  const exts=['txt','js','csv','html','png','mp3','ttf','zip','xyz','eml','log','diff','sqlite','pdf','exe'];
  const magic={png:Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),pdf:Buffer.from('%PDF-1.4\n'),mp3:Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x00','latin1'),zip:Buffer.from([0x50,0x4b,3,4,0,0,0,0]),sqlite:Buffer.from('SQLite format 3\x00'),exe:Buffer.from([0x4d,0x5a,0x90,0]),ttf:Buffer.from([0,1,0,0,0,0x10,0,0x80]),woff:Buffer.from('wOFF\x00\x01\x00\x00','latin1'),mp4:Buffer.from([0,0,0,0x18,0x66,0x74,0x79,0x70,0x6d,0x70,0x34,0x32])};
  const es = exts.map((x,i)=>({name:`f${i}.${x}`,data:Buffer.concat([magic[x]??Buffer.alloc(0),Buffer.alloc((i===0?1000:900),0x71)])}));
  await plantBytes(page,'/demo/k.zip',zip(es)); await open(page,'/demo/k.zip',1500);
  await page.keyboard.press('Alt+3'); await new Promise(r=>setTimeout(r,1500));
  console.log('PANEL', await page.evaluate(()=>[...document.querySelectorAll('[class*="marxy-card"]')].map(e=>e.className+': '+e.innerText.slice(0,60).replace(/\n/g,' ')).slice(0,12).join('\n')));
  await page.evaluate(()=>{const h=[...document.querySelectorAll('.marxy-card-head')].find(e=>/^Archive/.test(e.innerText)); if(h) h.click(); console.log; });
  await new Promise(r=>setTimeout(r,800));
  console.log('HEADS', await page.evaluate(()=>[...document.querySelectorAll('.marxy-card-head')].map(e=>e.innerText.replace(/\n/g,' ')).join(' | ')));
  const r = await page.evaluate(() => [...document.querySelectorAll('.marxy-arch-ranked')].map(r => {
    const bar=r.querySelector('.marxy-rank-bar'), i=bar?.querySelector('i');
    return `${r.innerText.replace(/\n/g,' ')} | fill=${i?.style.width} fillPx=${i?.getBoundingClientRect().width} barPx=${bar?.getBoundingClientRect().width}`;}));
  console.log('RANKS', r.length); console.log(r.join('\n'));
};
