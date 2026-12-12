import { setup, bytes, ver, sel, show } from './lib.mjs';
const kind = (page) => page.evaluate(() => { const s = window.marxy.handle.selection.state().selection; return s.kind + ':' + (s.node?.type ?? s.heading?.type ?? ''); });
export default async ({ boot, plantText, open }) => {
  const page = await boot();
  const cases = [
    ['ol-width', '9. a\n   - x\n10. b\n    - y\n\ntail\n', '9. a', 'Alt+ArrowDown'],
    ['fm-up', '---\ntitle: x\n---\n\npara\n', 'para', 'Alt+ArrowUp'],
    ['list-up', 'para\n- a\n- b\n\ntail\n', '- a', 'Alt+ArrowUp'],
    ['quote-down', 'text\n> q\n\ntail\n', 'text', 'Alt+ArrowDown'],
    ['th-rm', '| h | i |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |\n\ntail\n', '| h', 'd'],
    ['tr-down', '| h | i |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |\n\ntail\n', '| h', 'Alt+ArrowDown'],
    ['item-rm-only', '- only\n\ntail\n', '- only', 'd'],
    ['quote-rm-only', '> only\n\ntail\n', 'only', 'd'],
    ['crlf-rm', 'a\r\n\r\nb\r\n\r\nc', 'b', 'd'],
    ['crlf-last', 'a\r\n\r\nb\r\n\r\nc', 'c', 'Alt+ArrowUp'],
    ['rm-nested', '- a\n  - x\n  - y\n- b\n', '- x', 'd'],
  ];
  for (const [name, text, needle, key] of cases) {
    await setup(page, plantText, open, `${name}.md`, text);
    await sel(page, text, needle);
    const k = await kind(page);
    const v0 = await ver(page);
    await page.keyboard.press(key); await page.waitForTimeout(500);
    const a = await bytes(page); const v1 = await ver(page);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
    const u = await bytes(page);
    console.log(`${name} [${k}] ${key}\n  in : ${show(text)}\n  out: ${show(a)} steps=${v1 - v0}\n  undo ok=${u === text} ${u === text ? '' : show(u)}`);
  }
};
