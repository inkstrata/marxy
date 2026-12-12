const BOM = '\ufeff';
const FILES = {
  'q.csv': BOM + 'id,name,note,name\r\n1,"Smith, J","line one\r\nline two",x\r\n2,"say ""hi""",,y\r\n\r\n3,plain,end,z\r\n',
  'j.json': '{"a\\"b": "x\\ny \\u00e9", "n": 1.0e3, "arr": [1, [2, 3]], "é": {"k": null}, "dup": 1, "dup": 2}\n',
  'y.yaml': '# top\nname: demo # trailing\nlist:\n  - a: 1\n    b: |\n      multi\n      line\n  - c: "q: x"\nanchor: &x {k: v}\nref: *x\n',
  'l.jsonl': '{"a":1}\r\n\r\n{"b":"x\\ty"}\r\n{"c":[1,2]}\r\n',
  'app.log': '2026-10-14T16:02:11Z INFO  start\r\n\r\n2026-10-14T16:02:12Z WARN  \x1b[33mcolour\x1b[0m here\r\n    at foo (a.rs:1)\r\n2026-10-14T16:02:13Z ERROR boom\r\n',
  'p.patch': 'diff --git a/x.txt b/x.txt\r\nindex 1..2 100644\r\n--- a/x.txt\r\n+++ b/x.txt\r\n@@ -1,3 +1,3 @@\r\n one\r\n-two\r\n+TWO\r\n three\r\n\\ No newline at end of file\r\ndiff --git a/y.txt b/y.txt\r\n--- a/y.txt\r\n+++ b/y.txt\r\n@@ -1 +1 @@\r\n-a\r\n+b\r\n',
  'm.patch': 'diff --git a/x.txt b/x.txt\n--- a/x.txt\n+++ b/x.txt\n@@ -1 +1 @@\n-one\n+ONE\ndiff --git a/y.txt b/y.txt\n--- a/y.txt\n+++ b/y.txt\n@@ -1 +1 @@\n-a\n+b\n',
  'poem.txt': 'Roses are red,\nViolets are blue,\n\nSugar is sweet,\nAnd so are you.\n\n\nSecond poem here,\nwith two lines.\n',
};
const SEQ = (process.env.SEQ || 'k k k k k k k k k k j j j j j j j j j j').split(' ');
const only = process.env.ONLY;
const race = (p, ms, w) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL ' + w)), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [name, text] of Object.entries(FILES)) {
    if (only && !name.includes(only)) continue;
    console.log('\n=== ' + name);
    try {
      await plantText(page, '/demo/' + name, text);
      await race(open(page, '/demo/' + name), 10000, 'open');
      await page.waitForTimeout(700);
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
      let prev = '';
      for (let i = 0; i < SEQ.length; i++) {
        await race(page.keyboard.press(SEQ[i] === 'G' ? 'Shift+g' : SEQ[i]), 10000, SEQ[i]);
        await page.waitForTimeout(100);
        const bar = await page.evaluate(() => { const b = document.querySelector('.marxy-verb-bar'); const s = b && !b.hidden; return s ? { where: b.querySelector('.marxy-verb-bar-where')?.textContent, what: b.querySelector('.marxy-verb-bar-what')?.textContent } : null; });
        const cb = () => page.evaluate(() => { const l = window.marxy.handle.shell.calls.filter(c => c.method === 'clipboardWriteItem'); const rep = l.at(-1)?.args[0].find(r => r.type === 'public.utf8-plain-text'); return { n: l.length, t: rep ? new TextDecoder().decode(rep.bytes) : null }; });
        const n0 = (await cb()).n;
        await page.keyboard.press('c'); await page.waitForTimeout(120);
        const c = await cb();
        await page.keyboard.press('Shift+c'); await page.waitForTimeout(120);
        const C = await cb();
        const line = `key=${SEQ[i]} where=${JSON.stringify(bar?.where)} what=${JSON.stringify(bar?.what)}\n   c=${c.n > n0 ? JSON.stringify(c.t) : 'NOCOPY'}\n   Ctail=${JSON.stringify(C.t?.slice(-60))}`;
        if (line !== prev) console.log(`#${i} ` + line);
        prev = line;
      }
    } catch (e) { console.log('ERR', e.message); }
  }
};
