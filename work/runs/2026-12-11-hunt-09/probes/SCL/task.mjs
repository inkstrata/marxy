const MD = `# Tasks

- [ ] top one
  - [ ] nested a
    - [ ] deep a1
    - [ ] deep a2
  - [ ] nested b
- [ ] top two

1. [ ] numbered
   1. [ ] numbered nested

> - [ ] in quote
>   - [ ] in quote nested

- plain item
  - [ ] under plain

<details>
<summary>x</summary>

- [ ] in details

</details>

| a | b |
|---|---|
| x | <input type="checkbox"> |

- [ ] loose one

  more text

- [ ] loose two

  - [ ] loose nested
`;
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/tasks.md', MD);
  await open(page, '/demo/tasks.md'); await page.waitForTimeout(1500);
  const boxes = await page.evaluate(() => [...document.querySelectorAll('#doc input[type=checkbox][data-marxy-s]')].map((b, i) => { const r = b.getBoundingClientRect(); return { i, x: r.left + r.width / 2, y: r.top + r.height / 2, li: b.closest('li')?.textContent.trim().slice(0, 18) }; }));
  const src = () => page.evaluate(async () => new TextDecoder().decode(await window.marxy.handle.shell.readFile('/demo/tasks.md')));
  for (const b0 of boxes) {
    const b = await page.evaluate((i) => { const x = document.querySelectorAll('#doc input[type=checkbox][data-marxy-s]')[i]; x.scrollIntoView({block:'center'}); const r = x.getBoundingClientRect(); return { i, x: r.left + r.width/2, y: r.top + r.height/2, li: x.closest('li')?.textContent.trim().slice(0,18) }; }, b0.i); await page.waitForTimeout(150);
    const before = await page.evaluate(() => [...document.querySelectorAll('#doc input[type=checkbox][data-marxy-s]')].map(x => x.checked));
    await page.mouse.click(b.x, b.y); await page.waitForTimeout(300);
    const after = await page.evaluate(() => [...document.querySelectorAll('#doc input[type=checkbox][data-marxy-s]')].map(x => x.checked));
    const changed = after.map((v, i) => v !== before[i] ? i : -1).filter(i => i >= 0);
    console.log(b.i, JSON.stringify(b.li), 'changed', JSON.stringify(changed), changed.length === 1 && changed[0] === b.i ? 'ok' : 'WRONG');
    // undo to restore
    await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  }
};
