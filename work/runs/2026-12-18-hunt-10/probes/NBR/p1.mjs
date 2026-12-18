const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
export default async ({ boot, open, plantText, plantBytes }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const clip = () => page.evaluate(() => {
    const last = window.marxy.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1);
    const rep = last?.args[0].find((r) => r.type === 'public.utf8-plain-text');
    return rep ? new TextDecoder().decode(rep.bytes) : null;
  });
  const what = () => page.evaluate(() => document.querySelector('.marxy-verb-bar:not([hidden]) .marxy-verb-bar-what')?.textContent ?? null);
  const run = async (name, path, content, keys) => {
    try {
      if (typeof content === 'string') await plantText(page, path, content); else await plantBytes(page, path, content);
      await open(page, path);
      await page.waitForTimeout(800);
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
      const seen = [];
      for (const k of keys) { await T(page.keyboard.press(k)); await page.waitForTimeout(150); if (k==='c') seen.push(JSON.stringify(await clip())); else seen.push(await what()); }
      console.log(name, seen.join(' | '));
    } catch (e) { console.log(name, 'ERR', e.message); }
  };
  const K = ['g','g','c','j','c','j','c','j','c'];
  await run('jsonlog', '/demo/a.log', '2026-10-14T16:02:11Z INFO  start\n2026-10-14T16:02:13Z ERROR {"msg":"boom",\n  "stack":"at x"}\n    at foo (a.rs:1)\n2026-10-14T16:02:15Z INFO  end\n', K);
  const l1 = Uint8Array.from([...Buffer.from('2026-10-14T16:02:11Z INFO  caf'), 0xe9, ...Buffer.from('\n2026-10-14T16:02:13Z ERROR bo'), 0xe9, ...Buffer.from('m\n    at f\n')]);
  await run('latin1log', '/demo/b.log', l1, K);
  const u16 = Buffer.concat([Buffer.from([0xff,0xfe]), Buffer.from('2026-10-14T16:02:11Z INFO  start\n2026-10-14T16:02:13Z ERROR boom\n    at f\n','utf16le')]);
  await run('utf16log', '/demo/c.log', new Uint8Array(u16), K);
  await run('patchend', '/demo/d.patch', 'diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-one\n+ONE\n\\ No newline at end of file', K);
  await run('patchcrlf', '/demo/e.patch', 'diff --git a/x b/x\r\n--- a/x\r\n+++ b/x\r\n@@ -1,2 +1,2 @@\r\n-one\r\n+ONE\r\n\r\n two\r\n@@ -9 +9 @@\r\n-a\r\n+b\r\n', K);
};
