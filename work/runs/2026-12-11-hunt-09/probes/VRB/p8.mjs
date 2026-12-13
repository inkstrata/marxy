import { setup, bytes, ver, sel, menu, pick, show } from './lib.mjs';
export default async ({ boot, plantText, open }) => {
  const cases = [
    ['dd-none', 'one\ntwo\nthree\n\ntail\n', 'one', 'Dedupe lines'],
    ['dd-dup', 'one\none\ntwo\n\ntail\n', 'one', 'Dedupe lines'],
    ['dd-list', '- a\n- a\n- b\n\ntail\n', '- a', 'Dedupe lines'],
    ['dd-crlf', 'x\r\nx\r\ny\r\n\r\ntail', 'x', 'Dedupe lines'],
    ['dd-quote', '> x\n> x\n> y\n\ntail\n', '> x', 'Dedupe lines'],
    ['dd-last-nonl', 'a\na\nb', 'a', 'Dedupe lines'],
  ];
  for (const [name, text, needle, verb] of cases) {
    const page = await boot();
    await setup(page, plantText, open, `${name}.md`, text);
    await sel(page, text, needle);
    const items = await menu(page);
    const v0 = await ver(page);
    const ok = await pick(page, verb);
    const a = await bytes(page); const v1 = await ver(page);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
    const u = await bytes(page);
    console.log(`${name} offered=${items.includes(verb)} picked=${ok}\n  in : ${show(text)}\n  out: ${show(a)} steps=${v1 - v0} undo ${u === text ? 'ok' : 'NOT ' + show(u)}`);
  }
};
