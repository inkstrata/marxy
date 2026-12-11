// An app page (frame/app-page.ts: a folder's page) and the keys over it, and What a character is when the
// shell names a character late (proposals/inspector.ts). Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const files = { '/docs/a.md': '# A page\n\nSome words — and a dash.\n' };

test('Escape in the palette over an app page closes the palette, and the page stays until Escape is pressed on it', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p, { mod }) => {
    await p.evaluate(async () => {
      const page = (await import('/src/frame/app-page.ts')).openAppPage('probe', 'A probe');
      const start = document.createElement('button');
      start.type = 'button';
      start.dataset.marxyPrimary = '';
      start.textContent = 'Start';
      page.column.append(start);
    });
    await p.waitForSelector('.marxy-apppage');
    await p.keyboard.press(`${mod}+Shift+P`);
    await p.waitForFunction(() => document.activeElement?.classList.contains('marxy-palette-query'));
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.activeElement?.classList.contains('marxy-palette-query'));
    assert.ok(await p.evaluate(() => !!document.querySelector('.marxy-apppage')), 'the probe page is still open');
    await p.focus('.marxy-apppage [data-marxy-primary]');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('.marxy-apppage'));
  });
});

test('a character name the shell gives late puts no tip up once Alt is let go', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await p.waitForFunction(() => document.querySelector('.marxy-article p'));
    await p.evaluate(() => {
      window.__marxyHandle.shell.charName = () => new Promise((resolve) => setTimeout(() => resolve('late name'), 300));
    });
    const at = await p.evaluate(() => {
      const text = document.querySelector('.marxy-article p').firstChild;
      const r = document.createRange();
      r.setStart(text, 1);
      r.setEnd(text, 2);
      const box = r.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    });
    await p.mouse.move(at.x, at.y);
    await p.keyboard.down('Alt');
    await p.keyboard.up('Alt');
    await p.waitForTimeout(700);
    assert.equal(await p.evaluate(() => document.querySelectorAll('.marxy-charinfo').length), 0);
    // Held, the late name is shown.
    await p.keyboard.down('Alt');
    await p.waitForFunction(() => document.querySelector('.marxy-charinfo')?.textContent.includes('late name'));
    await p.keyboard.up('Alt');
  });
});

test('holding d removes one part, and a held j keeps moving the cursor', async () => {
  const paras = Array.from({ length: 12 }, (_, i) => `Para ${i + 1}.`).join('\n\n') + '\n';
  await withFrame({ files: { '/docs/p.md': paras }, open: ['/docs/p.md'] }, async (p) => {
    await p.waitForFunction(() => document.querySelector('.marxy-article p'));
    await p.evaluate(() => document.activeElement?.blur?.());
    const count = () => p.evaluate(() => document.querySelectorAll('.marxy-article p').length);
    const cursorAt = () => p.evaluate(() => [...document.querySelectorAll('.marxy-article p')].findIndex((e) => e.classList.contains('marxy-cursor')));
    // The auto-repeats of a held key: keydowns the browser marks `repeat`.
    const hold = (key, times) => p.evaluate(({ key, times }) => {
      for (let i = 0; i < times; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, repeat: true, bubbles: true, cancelable: true }));
    }, { key, times });
    await p.keyboard.press('j');
    await p.waitForFunction(() => document.querySelector('.marxy-article p.marxy-cursor'));
    const first = await cursorAt();
    await hold('j', 3);
    await p.waitForFunction((from) => [...document.querySelectorAll('.marxy-article p')].findIndex((e) => e.classList.contains('marxy-cursor')) >= from + 3, first);
    assert.ok((await cursorAt()) - first >= 3, 'three repeats of j moved the cursor three parts');
    // A held d: its repeats remove nothing; the press itself removes one part.
    await hold('d', 3);
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await count(), 12, 'repeats of d removed nothing');
    await p.keyboard.press('d');
    await p.waitForFunction(() => document.querySelectorAll('.marxy-article p').length === 11);
  });
});
