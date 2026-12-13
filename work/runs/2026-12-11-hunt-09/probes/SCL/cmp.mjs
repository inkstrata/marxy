export default async ({ boot, open }) => {
  const page = await boot('reading/the-case-for-ragged-lines.pdf');
  for (const [f, sel] of [['reading/the-case-for-ragged-lines.pdf', '.marxy-pdf-text'], ['documents/harbour-survey-2026.docx', '.marxy-office'], ['documents/tide-gauge-upgrade.pptx', '.marxy-office'], ['documents/harbour-survey-1998.doc', '.marxy-office'], ['documents/tide-gauge-review.ppt', '.marxy-office']]) {
    await open(page, '/demo/' + f); await page.waitForTimeout(2500);
    for (const w of ['the', 'a', 'tide', 'gauge']) {
      await page.keyboard.press('Escape'); await page.keyboard.press('Control+f'); await page.keyboard.press('Control+a'); await page.keyboard.type(w); await page.waitForTimeout(1500);
      const count = await page.textContent('.marxy-find-count');
      const dom = await page.evaluate(([sel, w]) => { const els = [...document.querySelectorAll(sel)]; const t = els.map(e => e.textContent).join(' ').toLowerCase(); return { n: els.length, c: t.split(w).length - 1 }; }, [sel, w]);
      console.log(f.split('/')[1].padEnd(34), w.padEnd(6), count.padEnd(10), JSON.stringify(dom));
    }
  }
};
