export default async ({ boot, shot, open, plantBytes }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const zip = new Uint8Array([0x50,0x4b,0x03,0x04,20,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]);
  for (const n of ['a.docm','b.xlsb','c.pptm','d.dotx','e.xlsm','f.docx']) {
    await plantBytes(page, '/demo/' + n, zip);
    await open(page, '/demo/' + n);
    await new Promise((r) => setTimeout(r, 700));
    const t = await Promise.race([page.evaluate(() => document.body.innerText.slice(0, 400).replace(/\s+/g, ' ')), new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]);
    console.log('>>', n, '::', t);
  }
};
