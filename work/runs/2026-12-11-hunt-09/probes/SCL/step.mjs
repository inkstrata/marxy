export default async ({ boot, open }) => {
  const page = await boot('notebooks/tide-heights.ipynb');
  await page.waitForTimeout(2500);
  await page.keyboard.press('Control+f'); await page.keyboard.type('e');
  await page.waitForTimeout(1500);
  const seq = [];
  for (let i = 0; i < 180; i++) {
    seq.push(await page.textContent('.marxy-find-count'));
    await page.keyboard.press('Enter'); await page.waitForTimeout(60);
  }
  console.log(seq.map(s => s.split(' of ')[0]).join(','));
  console.log(seq[0], 'last', seq[seq.length-1]);
};
