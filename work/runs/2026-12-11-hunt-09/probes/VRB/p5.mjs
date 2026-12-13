import { setup, bytes, ver, sel, show } from './lib.mjs';
export default async ({ boot, plantText, open }) => {
  const page = await boot();
  const cases = [
    ['e-item', '- a\n- b\n  - c\n- d\n', 'b\n', 'e', 'X'],
    ['e-ord', '1. a\n2. b\n   more\n3. c\n', '2. b', 'e', 'X'],
    ['e-quote', '> a\n> b\n\ntail\n', '> a', 'e', 'X'],
    ['e-quote-item', '> - a\n> - b\n\ntail\n', '> - a', 'e', 'X'],
    ['e-crlf', 'a\r\n\r\n- b\r\n  c\r\n- d\r\n', '- b', 'e', 'X'],
    ['e-task', '- [ ] a\n- [x] b\n', '- [x] b', 'e', 'X'],
    ['e-head', '# Title\n\ntext\n', '# Title', 'e', 'X'],
    ['e-fence', '```js\nlet a;\n```\n\ntail\n', '```js', 'e', 'X'],
    ['t-ord-task', '1. [ ] a\n2. [X] b\n', '2. [X]', 't', null],
    ['t-quote-task', '> - [ ] a\n> - [x] b\n', '> - [ ] a', 't', null],
    ['t-nested', '- [ ] a\n  - [x] b\n  - [ ] c\n', '- [x] b', 't', null],
    ['t-crlf', '- [ ] a\r\n- [x] b\r\n', '- [ ] a', 't', null],
  ];
  for (const [name, text, needle, key, type] of cases) {
    await setup(page, plantText, open, `${name}.md`, text);
    await sel(page, text, needle);
    const s = await page.evaluate(() => { const x = window.marxy.handle.selection.state().selection; const n = x.node ?? x.heading; return x.kind + ':' + n?.type; });
    const v0 = await ver(page);
    await page.keyboard.press(key); await page.waitForTimeout(700);
    if (type) { await page.keyboard.type(type); await page.waitForTimeout(200); await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
    const a = await bytes(page); const v1 = await ver(page);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(500);
    const u = await bytes(page);
    console.log(`${name} [${s}] ${key}${type ?? ''}\n  in : ${show(text)}\n  out: ${show(a)} steps=${v1 - v0}\n  undo ${u === text ? 'ok' : 'NOT: ' + show(u)}`);
  }
};
