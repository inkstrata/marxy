export default async ({ boot, open }) => {
  const page = await boot('mail/low-water-notice.eml');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  for (const f of ['mail/low-water-notice.eml','documents/harbour-survey-2026.docx','plans/pg16-upgrade-plan.md']) {
    await open(page, '/demo/' + f); await page.waitForTimeout(2000);
    await page.keyboard.press('Control+a'); await page.keyboard.press('Control+c');
    await page.waitForTimeout(700);
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    const marxyWrites = await page.evaluate(() => window.marxy.handle.shell.pasteboardNativeWrites);
    console.log('==', f, clip.length, 'marxyWrites', marxyWrites, 'activeEl', await page.evaluate(() => document.activeElement?.tagName + '.' + document.activeElement?.className));
    console.log(clip.replace(/\r\n(\r\n)+/g,'\n').slice(-700));
  }
};
