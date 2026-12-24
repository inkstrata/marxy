const files = {
  'b.rtf': Buffer.from('just plain words, not rtf\n'),
  'c.rtf': Buffer.concat([Buffer.from('{\\rtf1 hi'), Buffer.alloc(300, 0)]),
  'b.der': Buffer.alloc(200, 0x41),
  'b.crt': Buffer.from('-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n'),
  'b.doc': Buffer.from('not a doc\n'),
  'b.pdf': Buffer.from('%PDF-1.4\nbroken\n'),
};
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [n, b] of Object.entries(files)) {
    await plantBytes(page, '/demo/' + n, b); await open(page, '/demo/' + n, 1500);
    const t = await page.evaluate(() => (document.querySelector('.marxy-fcard')?.innerText ?? 'NOCARD').replace(/\n+/g,' / ').slice(0,330));
    console.log('###', n, '=>', t);
  }
};
