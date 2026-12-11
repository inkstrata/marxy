export default async ({ boot }) => {
  const page = await boot('reading/the-case-for-ragged-lines.pdf');
  await page.waitForTimeout(3000);
  await page.keyboard.press('Control+f'); await page.keyboard.type('the'); await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const layers = [...document.querySelectorAll('.marxy-pdf-text')];
    const per = layers.map((l) => { const spans = [...l.children]; const t = spans.map(s => s.textContent).join(' ').toLowerCase(); const t2 = l.textContent.toLowerCase(); return { spans: spans.length, joined: t.split('the').length - 1, glued: t2.split('the').length - 1, len: t2.length, inView: l.getBoundingClientRect().height }; });
    const marks = [...(CSS.highlights.get('marxy-find') ?? [])].length + [...(CSS.highlights.get('marxy-find-current') ?? [])].length;
    return { per, marks, count: document.querySelector('.marxy-find-count').textContent };
  });
  console.log(JSON.stringify(r));
};
