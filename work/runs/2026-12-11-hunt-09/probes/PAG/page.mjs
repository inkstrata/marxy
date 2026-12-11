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

\`\`\`json
{"a": [1,2,3]}
\`\`\`

\`\`\`csv
x,y
1,2
\`\`\`

Math $x^2$ and

$$
y=1
$$

Note[^1].

[^1]: The note.

## Last

End.
`;
const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('TIMEOUT')), ms))]);
export default async ({ boot, shot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/pag.md', doc);
  await open(page, '/demo/pag.md');
  const dump = async (label) => {
    const r = await T(page.evaluate(() => {
      const a = document.querySelector('article') ;
      return { len: a?.innerHTML.length, text: a?.innerText.slice(0, 1500), cls: [...document.querySelectorAll('.marxy-xray,.marxy-elide,.marxy-reveal-mark,[data-marxy-cursor],.marxy-cursor')].map(e => e.className + '|' + (e.textContent||'').slice(0,60)).slice(0,20), verb: document.querySelector('[class*=verb]')?.innerText };
    }));
    console.log('---', label, JSON.stringify(r, null, 1));
  };
  await dump('open');
  for (const k of ['j', 'j', 'x']) { await T(page.keyboard.press(k)); await page.waitForTimeout(300); }
  await dump('after j j x');
  await shot(page, 'x1');
  await T(page.keyboard.press('x')); await T(page.keyboard.press('X')); await page.waitForTimeout(300);
  await dump('after x X');
  await shot(page, 'x2');
  await T(page.keyboard.press('X'));
  for (const k of ['z', 'j', 'z', 'v']) { await T(page.keyboard.press(k)); await page.waitForTimeout(300); }
  await dump('fold/v');
  await shot(page, 'v1');
};
