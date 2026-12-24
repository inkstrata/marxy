import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';
nodeTest('IME keys in Find and the tray note', { skip, timeout: 120000 }, async () => {
  await withFrame({ files: { '/docs/a.md': '# A\n\nfoo one\n\nfoo two\n\nfoo three\n' }, open: ['/docs/a.md'] }, async (page, { mod }) => {
    await page.keyboard.press(`${mod}+f`);
    await page.waitForSelector('.marxy-find-input');
    await page.keyboard.type('foo');
    await new Promise((r) => setTimeout(r, 600));
    const count = () => page.evaluate(() => document.querySelector('.marxy-find-count')?.textContent);
    console.log('count before', await count());
    const send = (sel, init) => page.evaluate(([sel, init]) => { const el = document.querySelector(sel); const ev = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init }); el.dispatchEvent(ev); return ev.defaultPrevented; }, [sel, init]);
    console.log('Enter during composition: prevented =', await send('.marxy-find-input', { key: 'Enter', isComposing: true }), 'count', await count());
    console.log('Enter keyCode 229 (WebKit confirm): prevented =', await send('.marxy-find-input', { key: 'Enter', keyCode: 229 }), 'count', await count());
    const before = await count();
    await send('.marxy-find-input', { key: 'Escape', isComposing: true });
    console.log('Esc during composition: find still open =', await page.evaluate(() => !!document.querySelector('.marxy-find-input')));
  });
});
