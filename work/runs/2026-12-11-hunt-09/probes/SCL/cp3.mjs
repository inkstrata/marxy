const parts = {
  plain: 'Alpha text here.\n\nSecond paragraph alpha.\n',
  katex: 'Alpha $\\frac{a}{b}$ text.\n\nSecond para.\n',
  mermaid: 'Alpha text.\n\n```mermaid\ngraph TD\n  A[Zebra] --> B[Zed]\n```\n\nSecond para.\n',
  longcode: 'Alpha text.\n\n```js\nconst x = "' + 'zz '.repeat(500) + '";\n```\n\nSecond para.\n',
};
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [k, md] of Object.entries(parts)) {
    await plantText(page, `/demo/${k}.md`, '# T\n\n' + md); await open(page, `/demo/${k}.md`); await page.waitForTimeout(3000);
    const n0 = await page.evaluate(() => window.marxy.handle.shell.pasteboardNativeWrites);
    await page.locator('#doc p').first().click();
    await page.keyboard.press('Control+a'); await page.keyboard.press('Control+c'); await page.waitForTimeout(1200);
    const r = await page.evaluate((n0) => { const sh = window.marxy.handle.shell; const it = sh.lastPasteboardWrite; const k = it && Object.keys(it).find((t) => /plain|text/i.test(t)); return { w: sh.pasteboardNativeWrites - n0, txt: k ? new TextDecoder().decode(it[k]).slice(0, 300) : null, sel: getSelection().toString().length }; }, n0);
    console.log(k, JSON.stringify(r));
  }
};
