export default async ({ boot, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.mouse.click(600, 300);
  await page.keyboard.press('y');
  await page.waitForTimeout(400);
  await open(page, 'marxy:tray', 1200);
  const note = () => page.evaluate(() => ({ field: document.querySelector('.marxy-piece-note')?.value ?? null, n: document.querySelectorAll('.marxy-piece').length, title: document.title }));
  console.log('tray', JSON.stringify(await note()));
  await page.focus('.marxy-piece-note');
  await page.keyboard.type('typed note');
  await page.keyboard.press('Control+w');
  await page.waitForTimeout(800);
  console.log('after close', document_title(await page.title()));
  await open(page, 'marxy:tray', 1200);
  console.log('reopened', JSON.stringify(await note()));
  // second: switch with Back
  await page.focus('.marxy-piece-note');
  await page.keyboard.type('second');
  await open(page, '/demo/plans/pg16-upgrade-plan.md', 1200);
  await open(page, 'marxy:tray', 1200);
  console.log('after tab switch', JSON.stringify(await note()));
};
function document_title(t){return t}
