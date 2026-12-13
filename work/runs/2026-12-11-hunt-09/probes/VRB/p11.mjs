import { setup, bytes, ver, sel, show } from './lib.mjs';
export default async ({ boot, plantText, open }) => {
  const cases = [
    ['run-ol-down', '1. a\n2. b\n3. c\n4. d\n\ntail\n', '2. b', ['Shift+J'], 'Alt+ArrowDown'],
    ['run-ol-up', '1. a\n2. b\n3. c\n4. d\n\ntail\n', '3. c', ['Shift+J'], 'Alt+ArrowUp'],
    ['ol-single-down', '1. a\n2. b\n3. c\n', '1. a', [], 'Alt+ArrowDown'],
    ['ol-first-rm', '3. a\n4. b\n5. c\n', '3. a', [], 'd'],
    ['run-rm', 'p1\n\np2\n\np3\n\np4\n', 'p2', ['Shift+J'], 'd'],
    ['run-rm-last', 'p1\n\np2\n\np3\n\np4', 'p3', ['Shift+J'], 'd'],
    ['run-up-crlf', 'p1\r\n\r\np2\r\n\r\np3\r\n\r\np4', 'p3', ['Shift+J'], 'Alt+ArrowUp'],
  ];
  for (const [name, text, needle, nav, key] of cases) {
    const page = await boot();
    await setup(page, plantText, open, `${name}.md`, text);
    await sel(page, text, needle);
    for (const k of nav) { await page.keyboard.press(k); await page.waitForTimeout(200); }
    const s = await page.evaluate(() => { const x = window.marxy.handle.selection.state().selection; const n = x.node ?? x.heading; return x.kind + ':' + (n?.type ?? '') + ' ' + (x.range ? x.range.start + '-' + x.range.end : ''); });
    const v0 = await ver(page);
    await page.keyboard.press(key); await page.waitForTimeout(600);
    const a = await bytes(page); const v1 = await ver(page);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
    const u = await bytes(page);
    console.log(`${name} [${s}] ${key}\n  in : ${show(text)}\n  out: ${show(a)} steps=${v1 - v0} undo ${u === text ? 'ok' : 'NOT ' + show(u)}`);
  }
};
