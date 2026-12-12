import { setup, bytes, ver, sel, show } from './lib.mjs';
const kind = (page) => page.evaluate(() => { const s = window.marxy.handle.selection.state().selection; const n = s.node ?? s.heading; return s.kind + ':' + (n?.type ?? ''); });
export default async ({ boot, plantText, open }) => {
  let page;
  const cases = [
    ['01 fm-up', '---\ntitle: q\n---\n\nbody text\n', 'body text', [], 'Alt+ArrowUp'],
    ['02 quote-down', 'alpha\n> beta\n\ntail\n', 'alpha', [], 'Alt+ArrowDown'],
    ['03 ol-width', '9. a\n   - x\n10. b\n    - y\n\ntail\n', '9. a', [], 'Alt+ArrowDown'],
    ['04 cell-rm', '| h | i |\n|---|---|\n| 1 | 2 |\n\ntail\n', '| h', ['l'], 'd'],
    ['05 rm-between', 'para\n- a\n- b\n\nlazy\n\ntail\n', 'para', ['j'], 'd'],
    ['05b rm-hr', 'foo\n***\nbar\n\ntail\n', 'foo', ['j'], 'd'],
    ['06 task-up', '- [ ] t1\n- [x] t2\n\n  para in item\n- [ ] t3\n', 'para in item', [], 'Alt+ArrowUp'],
    ['07 quote-only', '> only\n\ntail\n', 'only', [], 'd'],
    ['09 ol-run', '1. a\n2. b\n3. c\n4. d\n\ntail\n', '2. b', ['Shift+J'], 'Alt+ArrowDown'],
    ['09b ol-rm', '3. a\n4. b\n5. c\n\ntail\n', '3. a', [], 'd'],
  ];
  for (const [name, text, needle, nav, key] of cases) {
    page = await boot();
    await setup(page, plantText, open, `v${name.split(' ')[0]}.md`, text);
    await sel(page, text, needle);
    for (const k of nav) { await page.keyboard.press(k); await page.waitForTimeout(200); }
    const k = await kind(page);
    await page.keyboard.press(key); await page.waitForTimeout(600);
    console.log(`${name} [${k}] ${key}\n  in : ${show(text)}\n  out: ${show(await bytes(page))}`);
  }
  const D = '# A\n\na text\n\n## A1\n\nx\n\n## A2\n\ny\n\n# B\n\nb text\n';
  for (const [how, key] of [['click', 'd'], ['click', 'Alt+ArrowDown'], ['bracket', 'd']]) {
    page = await boot();
    await setup(page, plantText, open, 'v08.md', D);
    if (how === 'click') await page.click('h2:has-text("A1")'); else { await page.keyboard.press('g'); await page.keyboard.press('g'); await page.keyboard.press(']'); }
    await page.waitForTimeout(300);
    const k = await kind(page);
    await page.keyboard.press(key); await page.waitForTimeout(600);
    console.log(`08 ${how} [${k}] ${key}: ${show(await bytes(page))}`);
  }
};
