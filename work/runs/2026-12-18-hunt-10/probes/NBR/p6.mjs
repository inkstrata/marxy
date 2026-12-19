const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const clip = () => page.evaluate(() => { const l = window.marxy.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1); const r = l?.args[0].find((r) => r.type === 'public.utf8-plain-text'); return r ? new TextDecoder().decode(r.bytes) : null; });
  const what = () => page.evaluate(() => document.querySelector('.marxy-verb-bar:not([hidden]) .marxy-verb-bar-what')?.textContent ?? null);
  const run = async (name, path, content, keys) => {
    await plantText(page, path, content); await open(page, path); await page.waitForTimeout(800);
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    const seen = [];
    for (const k of keys) { await T(page.keyboard.press(k)); await page.waitForTimeout(150); seen.push(k === 'c' ? JSON.stringify(await clip()) : k+':'+await what()); }
    console.log(name, seen.join(' | '));
  };
  const md = '# T\n\n```log\n2026-10-14T16:02:11Z INFO  start\n2026-10-14T16:02:13Z ERROR boom\n    at foo (a.rs:1)\n2026-10-14T16:02:15Z INFO  end\n```\n\ntext\n\n```diff\ndiff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-one\n+ONE\ndiff --git a/y b/y\n--- a/y\n+++ b/y\n@@ -1 +1 @@\n-a\n+b\n```\n';
  await run('mdlog', '/demo/s.md', md, ['g','g','j','l','j','j','c','j','c','j','j','j','j','c']);
  const md2 = md.replace(/\n/g, '\r\n');
  await run('mdlogcrlf', '/demo/t.md', md2, ['g','g','j','l','j','j','c','j','c','j','j','j','j','c']);
};
