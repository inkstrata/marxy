const doc = `# T

Inline $a<b$ and $a & b$ and $\\text{50% off}$ and $x_{1}^{2}$ and $\\frac{1}{2}$ and $\\badmacro$ and $\\mathbb{R}$ and $\\\\$ end.

$$
\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}
$$

$$ \\sum_{i=1}^{n} i $$

$$
\\unknownfn{x}
$$

> $$
> q = 1
> $$

- item $y$
  $$
  z
  $$

| m |
|--|
| $t^2$ |
`;
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/k.md', doc);
  await open(page, '/demo/k.md');
  await page.waitForTimeout(2500);
  console.log(await page.evaluate(() => {
    const a = document.querySelector('article');
    return [...a.querySelectorAll('.marxy-math, .marxy-math-block, .katex, .katex-error')].map(e => `${e.className.slice(0,30)} | ${e.getAttribute('data-marxy-s')}-${e.getAttribute('data-marxy-e')} | ${(e.getAttribute('title')||'')} | ${e.textContent.replace(/\s+/g,' ').slice(0,60)}`).join('\n');
  }));
  console.log(await page.evaluate(() => document.querySelector('article').innerText.replace(/\s+/g,' ').slice(0,500)));
};
