export default async ({ boot }) => {
  const page = await boot('reading/the-case-for-ragged-lines.pdf');
  await page.waitForTimeout(3000);
  await page.keyboard.press('Control+f'); await page.keyboard.type('the'); await page.waitForTimeout(1500);
  for (let i = 0; i < 17; i++) {
    const r = await page.evaluate(() => { const cur = [...(CSS.highlights.get('marxy-find-current') ?? [])][0]; return { c: document.querySelector('.marxy-find-count').textContent, cur: cur ? cur.toString() + '|' + (cur.startContainer.parentElement?.closest('.marxy-pdf-page')?.dataset?.page ?? cur.startContainer.parentElement?.className) : null, ctx: cur ? (cur.startContainer.textContent ?? '').slice(0, 40) : null }; });
    console.log(JSON.stringify(r));
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  }
  console.log(await page.evaluate(() => [...document.querySelectorAll('.marxy-pdf-text')].map(l => l.textContent).join('\n=====\n')));
};
