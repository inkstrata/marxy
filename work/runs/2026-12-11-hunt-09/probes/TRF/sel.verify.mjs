// TRF-03: a Source selection inside a fenced block, through the palette and the sheet.
export default async ({ boot, plantText, open }) => {
  const doc = '# T\n\nintro\n\n```js\nsay("a" -- b);\nx = "q"...\n```\n\nafter "z" -- y\n';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/fence.md', doc);
  await open(page, '/demo/fence.md');
  await page.keyboard.press('Control+e');
  await page.waitForFunction(() => document.body.dataset.marxyMode === 'source', null, { timeout: 10000 });
  await page.waitForSelector('.cm-content');
  const from = doc.indexOf('say('), to = doc.indexOf('\n```\n\nafter');
  await page.evaluate(async ([from, to]) => {
    const v = (await import('/src/source/editor.ts')).activeSourceEditor().view;
    v.dispatch({ selection: { anchor: from, head: to } }); v.focus();
  }, [from, to]);
  for (const name of ['Smart punctuation', 'Uppercase']) {
    await page.keyboard.press('Control+/');
    await page.keyboard.type(name);
    await page.waitForTimeout(500);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
    await page.waitForTimeout(800); console.log("dbg", await page.evaluate(() => [...document.querySelectorAll("dialog")].map(d => d.id + ":" + d.open + ":" + d.innerText.slice(0,300)).join(" | ")));
    await page.waitForTimeout(800);
    console.log('dbg', await page.evaluate(() => [...document.querySelectorAll('dialog')].map((d) => `${d.id}:${d.open}:${d.innerText.slice(0, 200).replace(/\n/g, '|')}`).join(' || ')));
    await page.waitForFunction(() => document.getElementById('marxy-transform')?.open, null, { timeout: 5000 });
    await page.waitForTimeout(500);
    console.log('--', name, '\n' + await page.evaluate(() => document.getElementById('marxy-transform').innerText));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
};
