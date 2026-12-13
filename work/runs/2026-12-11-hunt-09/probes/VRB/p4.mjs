import { setup, bytes, ver, sel, show } from './lib.mjs';
const kind = (page) => page.evaluate(() => { const s = window.marxy.handle.selection.state().selection; const n = s.node ?? s.heading; return s.kind + ':' + (n?.type ?? '') + '@' + (n ? n.src.start + '-' + n.src.end : ''); });
export default async ({ boot, plantText, open }) => {
  const page = await boot();
  const cases = [
    ['rm-list-merge', 'para\n- a\n- b\n\nlazy\n\ntail\n', 'para', ['j'], 'd'],
    ['rm-quote-setext', 'lazy\n> q\n\nHeading\n=======\n', 'lazy', ['j'], 'd'],
    ['task-para-up', '- [ ] t1\n- [x] t2\n\n  para in item\n- [ ] t3\n', 'para in item', [], 'Alt+ArrowUp'],
    ['item-para-down', '- a\n- b\n  - c\n  - d\n- e\n', 'b\n', [], 'Alt+ArrowDown'],
    ['rm-only-item', '## A\n\n- only item\n\n## B\n\nx\n', '- only', [], 'd'],
    ['rm-item-para', '- a\n- b\n\ntail\n', 'b\n', [], 'd'],
  ];
  for (const [name, text, needle, nav, key] of cases) {
    await setup(page, plantText, open, `${name}.md`, text);
    await sel(page, text, needle);
    for (const k of nav) { await page.keyboard.press(k); await page.waitForTimeout(150); }
    const k = await kind(page);
    const v0 = await ver(page);
    await page.keyboard.press(key); await page.waitForTimeout(500);
    const a = await bytes(page); const v1 = await ver(page);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
    const u = await bytes(page);
    console.log(`${name} [${k}] ${key}\n  in : ${show(text)}\n  out: ${show(a)} steps=${v1 - v0}\n  undo ok=${u === text}`);
  }
};
