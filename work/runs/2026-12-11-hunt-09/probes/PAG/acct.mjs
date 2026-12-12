const docs = {
 plain: '# T\n\nJust text.\n',
 rich: '---\nauthor: A\n---\n# T\n\n```json\n{"a":1}\n```\n\n```json\n{bad\n```\n\n$x$\n\n```mermaid\ngraph TD\nA-->B\n```\n',
 html: '# T\n\n<div style="color:red" onclick="x()">d <span>s</span></div>\n\n<script>alert(1)</script>\n\n<!-- c -->\n\n![r](https://e.test/a.png) ![h](http://e.test/b.png) ![f](file:///c:/x.png) ![m](missing.png)\n',
};
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [k, v] of Object.entries(docs)) {
    await plantText(page, `/demo/${k}.md`, v);
    await open(page, `/demo/${k}.md`);
    await page.waitForTimeout(800);
    console.log('==', k, JSON.stringify(await page.evaluate(() => {
      const a = [...document.querySelectorAll('.marxy-account')].filter(e => !e.closest('[hidden]')).map(e => e.innerText.replace(/\s+/g, ' '));
      const n = [...document.querySelectorAll('[class*=notice]')].filter(e => e.offsetParent).map(e => e.innerText.replace(/\s+/g, ' ').slice(0, 300));
      return { a, n };
    }), null, 1));
  }
};
