const be = (s) => { const b = Buffer.from(s, 'utf16le'); b.swap16(); return Buffer.concat([Buffer.from([0xfe, 0xff]), b]); };
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const sel = () => page.evaluate(() => ({ r: document.querySelector('.marxy-source-readout')?.textContent, size: document.querySelector('[data-marxy-fact="size"]')?.textContent, selected: document.querySelector('[data-marxy-fact="selection"]')?.textContent ?? null }));
  const src = async (name, bytes) => { await plantBytes(page, '/demo/' + name, bytes); await open(page, '/demo/' + name); await page.keyboard.press('Control+3'); await page.waitForTimeout(600); };
  // LOC-03/04: UTF-16 BE, 3 lines
  await src('be.txt', be('one\ntwo\nthree\n'));
  console.log('LOC-03 BE file bytes', 2 + 28, JSON.stringify(await sel()));
  await page.keyboard.press('Control+Home'); await page.keyboard.type('QQ'); await page.waitForTimeout(500);
  await page.keyboard.press('Control+End'); await page.waitForTimeout(300);
  console.log('LOC-04 after typing QQ, end of file (expect byte 34)', JSON.stringify(await sel()));
  await page.keyboard.press('Control+s'); await page.waitForTimeout(800); await page.keyboard.press('Control+w'); await page.waitForTimeout(500);
  await page.keyboard.press('Control+s'); await page.waitForTimeout(800); await page.keyboard.press('Control+w'); await page.waitForTimeout(500);
  // LOC-02: other mixed file  a LF b CR c CRLF d LF
  await src('m.txt', Buffer.from('a\nb\rc\r\nd\ne\n'));
  for (const n of [3, 4, 5]) {
    await page.keyboard.press('Control+k'); await page.waitForTimeout(250); await page.keyboard.type(':' + n); await page.waitForTimeout(300); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    console.log('LOC-02 mixed :' + n, JSON.stringify(await sel()));
  }
  // LOC-06: astral marks
  await src('s.txt', Buffer.from('\u{1F600}x\u200Bz\n', 'utf8'));
  await page.waitForTimeout(800);
  console.log('LOC-06 marks', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[title*="U+200B"]')].map((e) => e.title))));
  await page.keyboard.press('Control+Home'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(200);
  console.log('LOC-06 caret before U+200B', JSON.stringify(await sel()));
  // LOC-08: range in CRLF file
  await src('r2.txt', Buffer.from('a1\r\na2\r\na3\r\na4\r\na5\r\n'));
  await page.keyboard.press('Control+k'); await page.waitForTimeout(250); await page.keyboard.type(':2-4'); await page.waitForTimeout(300); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  console.log('LOC-08', JSON.stringify(await sel()));
};
