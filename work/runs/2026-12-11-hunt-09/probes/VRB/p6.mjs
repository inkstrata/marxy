import { setup, bytes, ver, sel, show } from './lib.mjs';
export default async ({ boot, plantText, open }) => {

  const D = '# A\n\na text\n\n## A1\n\nx\n\n## A2\n\ny\n\n# B\n\nb text\n';
  const cases = [
    ['sec-down', D, '## A1', 'Alt+ArrowDown'],
    ['sec-up', D, '## A2', 'Alt+ArrowUp'],
    ['sec-down-last', D, '# B', 'Alt+ArrowDown'],
    ['sec-rm-mid', D, '## A1', 'd'],
    ['sec-rm-last-nonl', '# A\n\na\n\n# B\n\nb', '# B', 'd'],
    ['promote', D, '## A1', '<'],
    ['demote', D, '## A1', '>'],
    ['demote-h6', '###### six\n\ntext\n', '###### six', '>'],
    ['promote-h1', D, '# B', '<'],
    ['setext-demote', 'Title\n=====\n\ntext\n\nSub\n---\n\nmore\n', 'Sub', '>'],
    ['sec-crlf-down', '# A\r\n\r\na\r\n\r\n# B\r\n\r\nb', '# A', 'Alt+ArrowDown'],
    ['sec-fm-up', '---\nt: 1\n---\n\n# A\n\na\n\n# B\n\nb\n', '# B', 'Alt+ArrowUp'],
  ];
  for (const [name, text, needle, key] of cases) {
    const page = await boot();
    await setup(page, plantText, open, `${name}.md`, text);
    await sel(page, text, needle);
    const s = await page.evaluate(() => { const x = window.marxy.handle.selection.state().selection; const n = x.node ?? x.heading; return x.kind + ':' + n?.type; });
    const v0 = await ver(page);
    await page.keyboard.press(key === '<' ? 'Shift+Comma' : key === '>' ? 'Shift+Period' : key); await page.waitForTimeout(700);
    const a = await bytes(page); const v1 = await ver(page);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(500);
    const u = await bytes(page);
    await page.keyboard.press('Control+Shift+z'); await page.waitForTimeout(500);
    const r = await bytes(page);
    console.log(`${name} [${s}] ${key}\n  in : ${show(text)}\n  out: ${show(a)} steps=${v1 - v0}\n  undo ${u === text ? 'ok' : 'NOT: ' + show(u)} redo ${r === a ? 'ok' : 'NOT ' + show(r)}`);
  }
};
