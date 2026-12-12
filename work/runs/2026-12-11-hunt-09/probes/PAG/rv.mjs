const doc = `---
title: Plan
author: Ann Ünï
date: 2026-09-14
tags: [a, b]
---

# Plan

Intro with "smart" quotes and \`code\` -- fine.  
Hard break above.

## Tasks

- [ ] one
- [x] two
  - [ ] nested

> [!NOTE]
> Heads up

| a | b |
|:--|--:|
| 1 | 2 |
| 3 | 4 |

\`\`\`json
{"a": [1,2,3]}
\`\`\`

\`\`\`csv
x,y
1,2
\`\`\`

\`\`\`diff
--- a
+++ b
@@ -1 +1 @@
-x
+y
\`\`\`

\`\`\`mermaid
graph TD
A-->B
\`\`\`

Math $x^2$ and

$$
y=1
$$

1. first
   para two
2. second

Note[^1].

![alt](missing.png)

<details><summary>raw</summary>hidden html</details>

[^1]: The note.

## Last

End.
`;
const lines = doc.split('\n');
const T = (p, ms = 8000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('TIMEOUT')), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/pag.md', doc);
  await open(page, '/demo/pag.md');
  const state = () => page.evaluate(() => {
    const v = document.querySelector('[class*=verb]')?.innerText.split('\n').slice(0, 2).join(' | ');
    const sel = document.querySelector('.marxy-cursor');
    return { v, t: sel ? sel.innerText.replace(/\s+/g, ' ').trim() : null, cls: sel ? sel.className : null };
  });
  const norm = (x) => x.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 16; i++) {
    try {
      await T(page.keyboard.press('j')); await page.waitForTimeout(120);
      const s0 = await T(state());
      await T(page.keyboard.press('Shift+X')); await page.waitForTimeout(250);
      const s1 = await T(state());
      const m = /:(\d+)(?:–(\d+))?/.exec(s0.v || '');
      const exp = m ? norm(lines.slice(+m[1] - 1, +(m[2] || m[1])).join('\n')) : null;
      const ok = s1.t !== null && exp !== null && s1.t === exp;
      console.log(i, ok ? 'OK ' : 'DIFF', JSON.stringify(s0.v), ok ? '' : '\n   exp=' + JSON.stringify(exp) + '\n   got=' + JSON.stringify(s1.t));
      await T(page.keyboard.press('Shift+X')); await page.waitForTimeout(100);
    } catch (e) { console.log(i, 'ERR', e.message); break; }
  }
};
