const pad = (b, n = 600) => Buffer.concat([Buffer.from(b), Buffer.alloc(n, 1)]);
const files = {
  'a.dmg': pad([0x78,0x01,0x73,0x0d]),
  'a.rpm': pad([0xed,0xab,0xee,0xdb]),
  'a.so': pad([0x7f,0x45,0x4c,0x46]),
  'a.mid': pad(Buffer.from('MThd')),
  'a.der': pad([0x30,0x82,0x01,0x0a]),
  'a.bin': pad([0x30,0x82,0x01,0x0a]),
  'a.wasm': pad([0,0x61,0x73,0x6d,1,0,0,0]),
  'a.msi': pad([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]),
  'a.key': pad([0x50,0x4b,3,4]),
  'a.xyz': pad([0x1f,0x8b,8,0]),
  'a.ff': pad(Buffer.from('farbfeld')),
  'a.avi': pad(Buffer.from('RIFF....AVI ')),
};
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [n, b] of Object.entries(files)) {
    await plantBytes(page, '/demo/' + n, b); await open(page, '/demo/' + n, 1000);
    const t = await page.evaluate(() => (document.querySelector('.marxy-fcard')?.innerText ?? 'NOCARD ' + document.body.innerText.slice(0,0)).replace(/\n+/g,' / ').slice(0,420));
    console.log('###', n, '=>', t);
  }
};
