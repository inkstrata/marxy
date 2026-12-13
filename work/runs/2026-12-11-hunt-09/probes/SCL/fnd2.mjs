const MD = `# Find after post-passes

Alpha frac text and Delta here.

$$\\frac{alpha}{delta}$$

Inline $\\frac{a}{b}$ and alpha again.

\`\`\`mermaid
graph TD
  A[Zebra start] --> B[Zebra end]
\`\`\`

\`\`\`js
const longline = "${'zz '.repeat(500)}";
function alpha() { return 1 }
\`\`\`

Final alpha line. Zebra in prose.
`;
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/f.md', MD); await open(page, '/demo/f.md');
  for (const wait of [300, 3000]) {
    await page.waitForTimeout(wait);
    for (const w of ['alpha', 'frac', 'zebra', 'zz']) {
      await page.keyboard.press('Escape'); await page.keyboard.press('Control+f'); await page.keyboard.press('Control+a'); await page.keyboard.type(w);
      await page.waitForTimeout(1500);
      const count = await page.textContent('.marxy-find-count');
      const vis = await page.evaluate((w) => { const t = document.querySelector('#doc').innerText.toLowerCase(); const dom = document.querySelector('#doc').textContent.toLowerCase(); return { inner: t.split(w).length - 1, text: dom.split(w).length - 1, svg: document.querySelectorAll('#doc svg').length, katex: document.querySelectorAll('#doc .katex').length }; }, w);
      console.log('after', wait, w, count, JSON.stringify(vis));
    }
  }
};
