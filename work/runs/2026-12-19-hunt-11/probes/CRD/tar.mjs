function tarEntry(name, body = '', type = '0') {
  const h = Buffer.alloc(512);
  h.write(name, 0, 'latin1'); h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
  h.write(body.length.toString(8).padStart(11, '0') + '\0', 124); h.write('00000000000\0', 136);
  h.write('        ', 148); h.write(type, 156); h.write('ustar\x0000', 257);
  let sum = 0; for (const x of h) sum += x;
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  const data = Buffer.alloc(Math.ceil(body.length / 512) * 512); data.write(body);
  return Buffer.concat([h, data]);
}
const end = Buffer.alloc(1024);
const files = {
  '/demo/unsafe.tar': Buffer.concat([tarEntry('../evil.txt', 'x'), end]),
  '/demo/abs.tar': Buffer.concat([tarEntry('/etc/passwd', 'x'), tarEntry('C:\\x\\y.txt', 'y'), end]),
  '/demo/ok.tar': Buffer.concat([tarEntry('a.txt', 'hello'), end]),
  '/demo/zerosize.tar': Buffer.concat([tarEntry('d/', '', '5'), end]),
  '/demo/cut2.tar': Buffer.concat([tarEntry('a.txt', 'hello'), Buffer.alloc(100, 1)]),
};
export default async ({ boot, open, plantBytes, real }) => {
  if (real) return;
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [p, bytes] of Object.entries(files)) {
    await plantBytes(page, p, new Uint8Array(bytes));
    await open(page, p); await page.waitForTimeout(1500);
    const t = await page.evaluate(() => [...document.querySelectorAll('section.marxy-pane')].map((s) => s.innerText).join(' ## ').replace(/\n+/g, ' | ').slice(0, 600));
    console.log(`\n== ${p}\n${t}`);
  }
};
