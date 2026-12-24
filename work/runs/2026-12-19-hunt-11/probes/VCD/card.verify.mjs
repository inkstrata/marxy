const files = {
  'v.rtf': Buffer.from('plain words, not rtf\n'),
  'v.crt': Buffer.from('-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n'),
  'v.pdf': Buffer.from('%PDF-1.4\nbroken\n'),
  'v.xyz': Buffer.alloc(300, 1),
};
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [n, b] of Object.entries(files)) {
    await plantBytes(page, '/demo/' + n, b); await open(page, '/demo/' + n, 1500);
    console.log('###', n, '=>', await page.evaluate(() => (document.querySelector('.marxy-fcard')?.innerText ?? 'NOCARD').replace(/\n+/g,' / ').slice(0,260)));
  }
};
