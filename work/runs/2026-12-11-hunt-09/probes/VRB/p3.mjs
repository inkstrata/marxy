import { setup, bytes, ver, sel, show } from './lib.mjs';
const kind = (page) => page.evaluate(() => { const s = window.marxy.handle.selection.state().selection; const n = s.node ?? s.heading; return s.kind + ':' + (n?.type ?? '') + '@' + (n ? n.src.start + '-' + n.src.end : ''); });
export default async ({ boot, plantText, open }) => {
  const page = await boot();
  const T = '| h | i |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |\n\ntail\n';
  const cases = [
    ['row-head-rm', T, ['l'], 'd'],
    ['row-head-down', T, ['l'], 'Alt+ArrowDown'],
    ['row-body1-up', T, ['l', 'j'], 'Alt+ArrowUp'],
    ['row-body2-rm', T, ['l', 'j', 'j'], 'd'],
    ['row-body1-rm', T, ['l', 'j'], 'd'],
    ['row-only-body-rm', '| h |\n|---|\n| 1 |\n', ['l', 'j'], 'd'],
  ];
  for (const [name, text, nav, key] of cases) {
    await setup(page, plantText, open, `${name}.md`, text);
    await sel(page, text, '| h');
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
