import { setup, bytes, ver, sel, menu, pick, show } from './lib.mjs';
export default async ({ boot, plantText, open }) => {
  const cases = [
    ['run-dd', 'a\na\nb\n\nc\nc\n\ntail\n', 'a\n'],
    ['run-dd-crlf', 'a\r\na\r\nb\r\n\r\nc\r\nc\r\n\r\ntail\r\n', 'a\r\n'],
    ['run-dd-nonl', 'x\nx\n\ny\ny', 'x\n'],
    ['run-dd-list', '- a\n- a\n\n- b\n- b\n\ntail\n', '- a'],
  ];
  for (const [name, text, needle] of cases) {
    const page = await boot();
    await setup(page, plantText, open, `${name}.md`, text);
    await sel(page, text, needle);
    await page.keyboard.press('Shift+J'); await page.waitForTimeout(250);
    const s = await page.evaluate(() => { const x = window.marxy.handle.selection.state().selection; return x.kind + ' ' + (x.range ? x.range.start + '-' + x.range.end : ''); });
    const items = await menu(page);
    const v0 = await ver(page);
    const ok = await pick(page, 'Dedupe lines');
    const a = await bytes(page); const v1 = await ver(page);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
    const u = await bytes(page);
    console.log(`${name} sel=${s} offered=${items.includes('Dedupe lines')} picked=${ok} menu=${show(items.slice(0,4))}\n  in : ${show(text)}\n  out: ${show(a)} steps=${v1 - v0} undo ${u === text ? 'ok' : 'NOT ' + show(u)}`);
  }
};
