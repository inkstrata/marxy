export default async ({ boot, open }) => {
  const page = await boot('sheets/tide-log-2026.xlsx');
  for (const f of ['sheets/tide-log-2026.xlsx','mail/low-water-notice.eml','site/harbour-notice.html','data/gauges.sqlite','archives/vendor-drop.zip']) {
    await open(page, '/demo/' + f); await page.waitForTimeout(2000);
    const probe = await page.evaluate(() => {
      const iframes = document.querySelectorAll('iframe').length;
      const t = (document.querySelector('section.marxy-pane')?.innerText ?? '');
      const w = (t.match(/[A-Za-z]{5,}/g) ?? []).filter(x => !/^(Places|Filter|files|folders|Outline)$/.test(x));
      return { iframes, len: t.length, sample: w.slice(10, 14) };
    });
    const word = probe.sample[0] ?? 'the';
    await page.keyboard.press('Escape'); await page.keyboard.press('Control+f'); await page.keyboard.press('Control+a'); await page.keyboard.type(word);
    await page.waitForTimeout(1200);
    console.log(f, JSON.stringify(probe), 'find', word, '->', await page.textContent('.marxy-find-count').catch(() => 'no field'));
    await page.keyboard.press('Escape');
  }
};
