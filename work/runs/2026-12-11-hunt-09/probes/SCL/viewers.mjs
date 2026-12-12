const FILES = ['reading/the-case-for-ragged-lines.pdf','documents/harbour-survey-2026.docx','documents/tide-gauge-upgrade.pptx','sheets/tide-log-2026.xlsx','mail/low-water-notice.eml','site/harbour-notice.html','archives/vendor-drop.zip','data/gauges.sqlite','data/p95-latency.csv'];
export default async ({ boot, open }) => {
  const page = await boot(FILES[0]);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  for (const f of FILES) {
    await open(page, '/demo/' + f); await page.waitForTimeout(2000);
    await page.evaluate(() => navigator.clipboard.writeText('SENTINEL'));
    await page.mouse.click(760, 420);
    await page.keyboard.press('Control+a'); await page.keyboard.press('Control+c');
    await page.waitForTimeout(700);
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    const n0 = await page.evaluate(() => window.marxy.handle.shell.pasteboardNativeWrites);
    console.log('==', f, 'clip', clip.length, 'marxy writes', n0, 'chrome?', /Filter files and folders|Places/.test(clip));
    console.log(JSON.stringify(clip.slice(0, 160)));
  }
};
