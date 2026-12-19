const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const clip = () => page.evaluate(() => { const l = window.marxy.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1); const r = l?.args[0].find((r) => r.type === 'public.utf8-plain-text'); return r ? new TextDecoder().decode(r.bytes) : null; });
  const what = () => page.evaluate(() => document.querySelector('.marxy-verb-bar:not([hidden]) .marxy-verb-bar-what')?.textContent ?? null);
  const run = async (name, path, content, keys) => {
    await plantText(page, path, content); await open(page, path); await page.waitForTimeout(800);
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    const seen = [];
    for (const k of keys) { await T(page.keyboard.press(k)); await page.waitForTimeout(150); seen.push(k === 'c' ? JSON.stringify(await clip()) : await what()); }
    console.log(name, seen.join(' | '));
  };
  const K = ['g','g','c','j','c','j','c'];
  const j = (o) => JSON.stringify(o);
  await run('jsonlog', '/demo/p.log', [j({level:30,time:1,msg:'start'}), j({level:50,time:2,msg:'boom',stack:'Error: x\n at a'}), j({level:30,time:3,msg:'end'})].join('\n')+'\n', K);
  await run('plainlog', '/demo/q.log', 'starting up\nloading config\nERROR 2026-10-14 boom\n', K);
  await run('mdfence', '/demo/r.md', '# T\n\n```diff\n--- a\n+++ b\n@@ -1 +1 @@\n-x\n+y\n```\n\ntext\n', K);
};
