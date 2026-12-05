// What the window does today, state by state: the pictures the mods report reads its "today" from.
// Run from apps/desktop: node scripts/shots.mjs <this file> --out <dir> --scale 1
export default async ({ boot, shot, open }) => {
  const safe = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      console.log(`skip ${name}: ${String(e.message).split('\n')[0]}`);
    }
  };
  const D = '/demo/';
  let page = await boot('plans/pg16-upgrade-plan.md');
  await shot(page, '01-places');
  const panels = [[2, 'metadata'], [3, 'outline'], [4, 'links'], [5, 'search'], [6, 'transforms'], [7, 'export'], [8, 'versions']];
  for (const [n, name] of panels) {
    await safe(name, async () => {
      await page.keyboard.press(`Alt+${n}`);
      await shot(page, `0${n}-${name}`, { wait: 900 });
    });
  }
  await safe('settings', async () => {
    await page.keyboard.press('Control+,');
    await shot(page, '10-settings', { wait: 1200 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  });
  await safe('studio', async () => {
    await page.keyboard.press('Control+Alt+t');
    await shot(page, '11-studio', { wait: 2500 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  });
  await safe('split', async () => {
    await page.keyboard.press('Alt+3');
    await page.evaluate((p) => window.marxy.handle.open(p, { target: 'other' }), `${D}reading/on-the-measure.md`);
    await shot(page, '12-split-two-documents', { wait: 2000 });
  });
  await safe('tray', async () => {
    await page.keyboard.press('Shift+T');
    await shot(page, '13-tray-app-page', { wait: 900 });
    await page.keyboard.press('Escape');
  });

  page = await boot('plans/pg16-upgrade-plan.md');
  await safe('read-source', async () => {
    await page.keyboard.press('Control+2');
    await shot(page, '14-read-beside-source', { wait: 2500 });
    await page.keyboard.press('Control+1');
    await page.waitForTimeout(600);
  });
  await safe('changes', async () => {
    await page.keyboard.press('j');
    await page.keyboard.press('j');
    await page.keyboard.press('d');
    await page.waitForTimeout(500);
    await page.keyboard.press('Shift+R');
    await shot(page, '15-changes-page-beside', { wait: 2000 });
  });
  await safe('transform-sheet', async () => {
    await page.keyboard.press('Control+/');
    await shot(page, '16-transform-sheet', { wait: 1500 });
    await page.keyboard.press('Escape');
  });
  await safe('folder', async () => {
    await page.evaluate(async () => {
      const m = await import('/src/frame/folder-page.ts');
      await m.openFolderPage(window.marxy.handle, '/demo/plans');
    });
    await shot(page, '17-folder-page', { wait: 1200 });
    await page.keyboard.press('Escape');
  });
  await safe('line', async () => {
    await page.keyboard.press('Control+p');
    await page.keyboard.type('>');
    await shot(page, '18-line-commands', { wait: 900 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  });

  page = await boot('archives/harbour-survey-2026.zip');
  const viewers = [
    ['archive', 'archives/harbour-survey-2026.zip', 2],
    ['pdf', 'reading/the-case-for-ragged-lines.pdf', 3],
    ['image', 'images/harbour-at-low-water.jpg', 2],
    ['sqlite', 'data/gauges.sqlite', 3],
    ['csv-table', 'data/p95-latency.csv', 3],
    ['json-tree', 'data/soundings.json', 3],
    ['log', 'logs/build-2026-10-14.log', 3],
    ['mail', 'mail/low-water-notice.eml', 2],
    ['patch', 'patches/fix-refresh-header.patch', 3],
    ['notebook', 'notebooks/tide-heights.ipynb', 3],
    ['font', 'fonts/TidemarkSans-Regular.ttf', 2],
    ['sheet', 'sheets/tide-log-2026.xlsx', 3],
    ['transcript', 'transcripts/2026-10-12-session.jsonl', 3],
    ['docx', 'documents/harbour-survey-2026.docx', 3],
    ['code', 'src/indexer.rs', 3],
    ['card', 'cache/index.tmk', 2],
    ['media', 'media/bell-buoy.wav', 2],
    ['html', 'site/harbour-notice.html', 2],
  ];
  let i = 20;
  for (const [name, file, panel] of viewers) {
    await safe(name, async () => {
      await open(page, D + file, 1800);
      await page.keyboard.press(`Alt+${panel}`);
      await shot(page, `${i}-kind-${name}`, { wait: 1200 });
      // The same key again folds the drawer back to the rail; show it again for the next one.
    });
    i += 1;
  }
};
