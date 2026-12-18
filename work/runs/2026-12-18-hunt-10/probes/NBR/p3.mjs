export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const clip = () => page.evaluate(() => { const l = window.marxy.shell.calls.filter(c=>c.method==='clipboardWriteItem'); const r=l.at(-1)?.args[0].find(r=>r.type==='public.utf8-plain-text'); return l.length+':'+(r?new TextDecoder().decode(r.bytes):null);});
  const md = `# Title with $x^2$ here

| a | b |
|---|---|
| $y_1$ | two |
| three | **four** |

Text with a note.[^1] and math $a_b$ and a link [lnk](#title-with-x2-here).

[^1]: The footnote body.

<details><summary>Fold me</summary>

Hidden body.

</details>

- [ ] task one
- [x] task two

Term  
: def
`;
  await plantText(page, '/demo/m.md', md);
  await open(page, '/demo/m.md');
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.click('.marxy-article p');
  await page.keyboard.press('Control+a'); await page.waitForTimeout(300);
  await page.keyboard.press('Control+c'); await page.waitForTimeout(500);
  console.log(JSON.stringify(await clip()));
  console.log('PAGE', JSON.stringify(await page.evaluate(() => document.querySelector('.marxy-article').innerText)));
  // selection of table only
  await page.evaluate(() => { const t=document.querySelector('.marxy-article table'); const r=document.createRange(); r.selectNodeContents(t); const s=getSelection(); s.removeAllRanges(); s.addRange(r); });
  await page.keyboard.press('Control+c'); await page.waitForTimeout(500);
  console.log('TABLE', JSON.stringify(await clip()));
  await page.evaluate(() => { const t=document.querySelector('.marxy-article h1'); const r=document.createRange(); r.selectNodeContents(t); const s=getSelection(); s.removeAllRanges(); s.addRange(r); });
  await page.keyboard.press('Control+c'); await page.waitForTimeout(500);
  console.log('H1', JSON.stringify(await clip()));
};
