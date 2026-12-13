import { readingOf, setsPlainReading, carriesMarkdown } from '../../../../../packages/core/src/reading/index.ts';
const u16 = (s, le = true) => { const o = new Uint8Array(2 + s.length*2); o[0]=le?0xff:0xfe; o[1]=le?0xfe:0xff; for (let i=0;i<s.length;i++){ const c=s.charCodeAt(i); o[2+i*2]=le?c&255:c>>8; o[3+i*2]=le?c>>8:c&255;} return o; };
const md = '# Title\n\nSome `code` here and a [link](http://x.y) too.\n';
for (const [k, b] of Object.entries({ utf8: new TextEncoder().encode(md), utf16le: u16(md), utf16be: u16(md,false) })) {
  console.log(k, 'sets', setsPlainReading('/r/a.txt', b, 'article'), 'reading', readingOf('/r/a.txt', b, 'article')?.id ?? null);
}
