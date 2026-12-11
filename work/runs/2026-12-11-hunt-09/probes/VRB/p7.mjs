import { setup, bytes, ver, show } from './lib.mjs';
const selk = (page) => page.evaluate(() => { const x = window.marxy.handle.selection.state().selection; const n = x.node ?? x.heading; return x.kind + ':' + n?.type; });
export default async ({ boot, plantText, open }) => {
  const D = '# A\n\na text\n\n## A1\n\nx\n\n## A2\n\ny\n\n# B\n\nb text\n';
  for (const how of ['click', 'g g j', 'g g ]']) {
    for (const key of ['d', 'Alt+ArrowDown', 'Shift+Period']) {
      const page = await boot();
      await setup(page, plantText, open, `h.md`, D);
      if (how === 'click') { await page.click('h2:has-text("A1")'); await page.waitForTimeout(300); }
      else { for (const k of how.split(' ')) { await page.keyboard.press(k); await page.waitForTimeout(150); } if (how === 'g g j') for (const k of ['j','j']) { await page.keyboard.press(k); await page.waitForTimeout(150); } else await page.keyboard.press(']'); }
      const s = await selk(page);
      await page.keyboard.press(key === 'Shift+Period' ? 'Shift+Period' : key); await page.waitForTimeout(600);
      const a = await bytes(page);
      const notice = await page.$$eval('[role=status], .marxy-notice', (e) => e.map((x) => x.textContent).join('|')).catch(() => '');
      console.log(`${how} [${s}] ${key}: ${show(a)} notice=${show(notice)}`);
    }
  }
  // no-op feedback
  const page = await boot();
  const t = 'Title\n=====\n\ntext\n\nSub\n---\n\nmore\n';
  await setup(page, plantText, open, 'set.md', t);
  await page.click('h2'); await page.waitForTimeout(300);
  await page.keyboard.press('Shift+Period'); await page.waitForTimeout(600);
  console.log('setext >', show(await bytes(page)), show(await page.evaluate(() => document.body.innerText.match(/Not[^\n]*|cannot[^\n]*/i)?.[0] ?? 'no notice text')));
};
