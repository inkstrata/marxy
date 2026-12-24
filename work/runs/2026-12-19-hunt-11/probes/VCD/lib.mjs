import zlib from 'node:zlib';
export function crc32(b){let c,t=[];for(let n=0;n<256;n++){c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}let r=0xffffffff;for(const x of b)r=t[(r^x)&255]^(r>>>8);return(r^0xffffffff)>>>0}
// entries: {name, data(Buffer), satSize?:bool, dir?:bool}
export function zip(entries){const parts=[];const cd=[];let off=0;
 for(const e of entries){const name=Buffer.from(e.name);const data=e.dir?Buffer.alloc(0):Buffer.from(e.data??'');const crc=crc32(data);
  const lh=Buffer.alloc(30);lh.writeUInt32LE(0x04034b50,0);lh.writeUInt16LE(20,4);lh.writeUInt16LE(0,8);lh.writeUInt32LE(crc,14);lh.writeUInt32LE(data.length,18);lh.writeUInt32LE(data.length,22);lh.writeUInt16LE(name.length,26);
  parts.push(lh,name,data);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt32LE(crc,16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(e.satSize?0xffffffff:data.length,24);c.writeUInt16LE(name.length,28);c.writeUInt32LE(off,42);
  cd.push(c,name);off+=30+name.length+data.length;}
 const cdb=Buffer.concat(cd);const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(cdb.length,12);end.writeUInt32LE(off,16);
 return Buffer.concat([...parts,cdb,end]);}
export const panel = (page) => page.evaluate(() => [...document.querySelectorAll('[class*="marxy-card"]')].filter(e=>e.className.toString().match(/marxy-card(-body)?\b/)).map(e=>e.innerText).join('\n---\n').slice(0,3000));
export const text = (page) => page.evaluate(() => document.body.innerText.slice(0,4000));
