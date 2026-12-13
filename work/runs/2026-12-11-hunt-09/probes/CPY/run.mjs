export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const race = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]);
  for (const [file, body] of [['/demo/t.csv', 'city,high,low\nLisbon,24,16\nOslo,11,4\nCairo,35,22\n'], ['/demo/a.log', ['2024-05-01 10:00:00 INFO one', '2024-05-01 10:00:01 INFO two', '2024-05-01 10:00:02 INFO three', ''].join('\n')], ['/demo/o.md', '# H\n\nPara one.\n\nPara two.\n\nPara three.\n']]) {
    await plantText(page, file, body);
    await open(page, file);
    await page.waitForTimeout(800);
    await page.keyboard.press('j');
    await page.keyboard.press('j');
    await page.keyboard.press('Shift+J');
    await page.keyboard.press('Shift+J');
    await page.keyboard.press('y');
    await page.waitForTimeout(300);
    const r = await race(page.evaluate(async () => {
      const { trayPieces } = await import('/src/tray/tray.ts');
      const { piecesAsMarkdown } = await import('/src/tray/markdown.ts');
      const p = trayPieces();
      return { n: p.length, last: p.at(-1), md: piecesAsMarkdown(p.slice(-1)) };
    }));
    console.log(file, JSON.stringify(r));
  }
};
