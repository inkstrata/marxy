export default async ({ boot, open, plantBytes }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const l1 = Uint8Array.from([...Buffer.from('2026-10-14T16:02:11Z INFO  caf'), 0xe9, ...Buffer.from('\n2026-10-14T16:02:13Z ERROR bo'), 0xe9, ...Buffer.from('m\n')]);
  await plantBytes(page, '/demo/b.log', l1);
  await open(page, '/demo/b.log');
  console.log('shown', JSON.stringify(await page.evaluate(() => document.querySelector('pre.marxy-run')?.textContent)));
  // csv latin-1
  await plantBytes(page, '/demo/c.csv', Uint8Array.from([...Buffer.from('city,n\ncaf'), 0xe9, ...Buffer.from(',1\nx,2\n')]));
  await open(page, '/demo/c.csv');
  await page.evaluate(() => document.activeElement.blur());
  for (const k of ['g','g','c']) { await page.keyboard.press(k); await page.waitForTimeout(200); }
  console.log('csv shown', JSON.stringify(await page.evaluate(() => document.querySelector('.marxy-article')?.textContent.slice(0,60))));
  console.log('csv copy', JSON.stringify(await page.evaluate(() => { const l = window.marxy.shell.calls.filter(c=>c.method==='clipboardWriteItem').at(-1); const r=l?.args[0].find(r=>r.type==='public.utf8-plain-text'); return r?new TextDecoder().decode(r.bytes):null;})));
};
