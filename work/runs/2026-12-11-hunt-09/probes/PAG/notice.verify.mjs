const docs = {
  divimg: '# T\n\n<div style="color:red">d <span>s</span></div>\n\n![r](https://e.test/a.png) ![h](http://e.test/b.png)\n',
  detimg: '# T\n\n<details><summary>s</summary>d</details>\n\n![r](https://e.test/a.png) ![h](http://e.test/b.png)\n',
};
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [k, d] of Object.entries(docs)) {
    await plantText(page, `/demo/${k}.md`, d);
    await open(page, `/demo/${k}.md`);
    await page.waitForTimeout(800);
    const n = await page.evaluate(() => [...document.querySelectorAll('[class*=notice]')].map((e) => e.innerText.replace(/\s+/g, ' ')).filter(Boolean));
    console.log(k, JSON.stringify(n));
  }
};
