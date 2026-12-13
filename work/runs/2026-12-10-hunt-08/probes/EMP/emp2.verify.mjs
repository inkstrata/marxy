export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const plant = async (name, bytes) => { const path = '/demo/w-' + name; await plantBytes(page, path, Buffer.from(bytes)); await open(page, path, 900); };
  const find = (re) => page.evaluate((s) => { const x = document.body.innerText.replace(/\s+/g, ' '); const m = new RegExp(s, 'i').exec(x); return m ? m[0] : null; }, re.source);
  for (const [n, b] of [['a.pem', []], ['b.pem', [10]], ['c.svg', [0xEF, 0xBB, 0xBF]]]) {
    await plant(n, b);
    console.log('EMP-01', n, JSON.stringify(b), '|', await find(/[^.]*so it is not text\./), '|', await find(/encoding [^ ]+ ?·? ?[^f]*first/));
  }
  await plant('z.json', []);
  console.log('EMP-02 page:', await find(/This file is empty[^A-Z]*/));
  await page.keyboard.press('Alt+2'); await page.waitForTimeout(500);
  console.log('EMP-02 meta:', await find(/It does not read as JSON[^.]*\./), '|', await find(/Size [^·]*/));
};
