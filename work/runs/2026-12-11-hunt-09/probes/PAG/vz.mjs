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
    const x = document.querySelector('.marxy-xray-current');
    const sel = document.querySelector('.marxy-cursor');
    return { v, x: x ? x.textContent : null, sel: sel ? sel.tagName + ':' + (sel.getAttribute('data-marxy-s')) + '-' + sel.getAttribute('data-marxy-e') : null };
  });
  const vis = () => page.evaluate(() => { const a = document.querySelector('article'); const c = a.cloneNode(true); c.querySelectorAll('.marxy-elide,.marxy-xray,aside').forEach(e => e.remove()); return { t: c.innerText.replace(/\s+/g,' ').slice(0,300), v: document.querySelector('[class*=verb]')?.innerText.split('\n').slice(0,2).join(' | ') }; });
  for (let i = 0; i < 16; i++) {
    try {
      await T(page.keyboard.press('j')); await page.waitForTimeout(120);
      const a = await T(vis());
      await T(page.keyboard.press('v')); await page.waitForTimeout(250);
      const b = await T(vis());
      await T(page.keyboard.press('Escape')); await page.waitForTimeout(100);
      await T(page.keyboard.press('z')); await page.waitForTimeout(250);
      const c = await T(vis());
      await T(page.keyboard.press('z')); await page.waitForTimeout(100);
      console.log(i, JSON.stringify(a.v), '\n  v:', JSON.stringify(b.t), '\n  z:', JSON.stringify(c.t));
    } catch (e) { console.log(i, 'ERR', e.message); break; }
  }
};
