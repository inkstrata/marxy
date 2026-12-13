const u16 = (s) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = 0xff; b[1] = 0xfe; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2+i*2] = c&255; b[3+i*2] = c>>8; } return b; };
export default async ({ boot, shot, open, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantBytes(page, '/demo/lk/notes16.md', u16('# Notes\n\nline three here\nline four here\nline five here\n'));
  await plantText(page, '/demo/lk/from.md', '# From\n\nSee [the notes](notes16.md#L3) for more.\n');
  await open(page, '/demo/lk/from.md');
  await page.evaluate(() => window.marxy.handle.frame().left.show('links'));
  await page.waitForTimeout(1500);
  await shot(page, 'links');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row]')].map(e => e.dataset.marxyLeftRow));
  console.log(JSON.stringify(rows));
  const row = page.locator('.marxy-drawer [data-marxy-left-row*="notes16"]').first();
  await row.click().catch(e => console.log('click', String(e).slice(0, 100)));
  await page.keyboard.press('p');
  await page.waitForTimeout(1200);
  await shot(page, 'links-peek');
  console.log(await page.evaluate(() => document.querySelector('.marxy-l-peek')?.textContent ?? 'no peek'));
};
