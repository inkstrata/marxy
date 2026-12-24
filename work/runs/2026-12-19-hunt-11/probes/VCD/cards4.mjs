const pad = (b, n = 600) => Buffer.concat([Buffer.from(b), Buffer.alloc(n, 1)]);
const files = { 'a.dmg': pad([0x78,0x01,0x73,0x0d]), 'a.so': pad([0x7f,0x45,0x4c,0x46]), 'a.msi': pad([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]), 'a.bin': pad([0x30,0x82,0x01,0x0a]) };
export default async ({ boot, plantBytes, open, shot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [n, b] of Object.entries(files)) {
    await plantBytes(page, '/demo/' + n, b); await open(page, '/demo/' + n, 1500);
    console.log('###', n, '=>', await page.evaluate(() => { const v = document.querySelector('[data-marxy-viewer]'); return (v?.getAttribute('data-marxy-viewer') ?? '?') + ' | ' + (v?.innerText ?? document.body.innerText).replace(/\n+/g,' / ').slice(0,300); }));
    await shot(page, n.replace('.', '-'));
  }
};
