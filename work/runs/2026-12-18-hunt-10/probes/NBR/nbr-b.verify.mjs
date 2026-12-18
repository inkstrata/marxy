const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const clip = () => page.evaluate(() => { const l = window.marxy.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1); const r = l?.args[0].find((r) => r.type === 'public.utf8-plain-text'); return r ? new TextDecoder().decode(r.bytes) : null; });
  const blur = () => page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  // NBR-01: math with a subscript, in a list item and a heading-free paragraph
  await plantText(page, '/demo/v1.md', 'Para $a_b$ end.\n\n- item $z_2$ here\n\nPlain $x^2$ ok.\n');
  await open(page, '/demo/v1.md'); await page.waitForTimeout(800); await blur();
  await page.click('.marxy-article p');
  await T(page.keyboard.press('Control+a')); await T(page.keyboard.press('Control+c')); await page.waitForTimeout(300);
  console.log('NBR-01 clip', JSON.stringify(await clip()));
  console.log('NBR-01 vlist-s', await page.evaluate(() => document.querySelectorAll('.katex-html .vlist-s').length));
  // NBR-08
  const keys = ['g','g','c','j','c','j','c'];
  const j = (o) => JSON.stringify(o);
  for (const [name, path, text] of [
    ['jsonl', '/demo/v2.log', [j({level:30,time:1,msg:'start'}), j({level:50,time:2,msg:'boom'}), j({level:30,time:3,msg:'end'})].join('\n') + '\n'],
    ['bare', '/demo/v3.log', 'starting up\nloading config\nsecond line\n'],
    ['control', '/demo/v4.log', '2026-10-14T16:02:11Z INFO start\n2026-10-14T16:02:13Z ERROR boom\n2026-10-14T16:02:15Z INFO end\n'],
  ]) {
    await plantText(page, path, text); await open(page, path); await page.waitForTimeout(800); await blur();
    const seen = [];
    for (const k of keys) { await T(page.keyboard.press(k)); await page.waitForTimeout(150); if (k === 'c') seen.push(JSON.stringify(await clip())); }
    console.log('NBR-08', name, seen.join(' | '));
  }
};
