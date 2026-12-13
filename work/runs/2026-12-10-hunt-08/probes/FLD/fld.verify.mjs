// Verifier Q: own variants of FLD-01..04. Run: node --test <this file> from the worktree root.
import { after, test } from 'node:test';
import { openBrowser } from '../../../../../apps/desktop/test/support/kit.mjs';
import { bootTwoPanes, closeHarness } from '../../../../../apps/desktop/test/support/two-pane.mjs';
import { withFrame } from '../../../../../apps/desktop/test/support/frame.mjs';
after(() => closeHarness());
const dec = (b) => new TextDecoder().decode(b);
const state = (page) => page.evaluate(async () => { const h = window.__marxyHandle; const ps = h.panes().panes; const p = ps[0]; const store = p.content.store();
  return { store: dec0(store.snapshot().buffer.bytes), cm: document.querySelector('.cm-content')?.textContent.slice(0, 40), unfolded: p.view.sourceHasUnfoldedEdits(), held: p.view.sourceHeldApart(),
    notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent.slice(0, 60)) };
  function dec0(b) { return new TextDecoder().decode(b); } });
const save = (page, f) => page.evaluate(async (f) => { const h = window.__marxyHandle; const r = await h.panes().panes[0].content.save(); return { save: r, disk: new TextDecoder().decode(await h.shell.readFile(f)).slice(0, 60) }; }, f);

for (const variant of ['typed-then-click', 'typed-click-body-first-then-box']) {
  test('FLD-01 ' + variant, { timeout: 120000 }, async () => {
    const browser = await openBrowser();
    try {
      const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
      await bootTwoPanes(page, { files: { '/r/X.md': '# Title\n\n- [ ] one\n- [ ] two\n\nlast\n' }, open: ['/r/X.md', '/r/X.md'], full: true });
      await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.setMode('source'));
      await page.waitForSelector('.cm-content'); await page.focus('.cm-content'); await page.keyboard.type('TYPED ');
      const pos = (n) => page.evaluate((n) => { const li = window.__marxyHandle.panes().panes[1].article.querySelectorAll('li')[n]; const r = (li.querySelector('input') ?? li).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, n);
      if (variant !== 'typed-then-click') { const a = await page.evaluate(() => { const r = window.__marxyHandle.panes().panes[1].article.getBoundingClientRect(); return { x: r.x + r.width - 20, y: r.y + r.height - 20 }; }); await page.mouse.click(a.x, a.y); await page.waitForTimeout(500); }
      const b = await pos(1); await page.mouse.click(b.x, b.y); await page.waitForTimeout(800);
      console.log(variant + ' ' + JSON.stringify(await state(page)));
    } finally { await browser.close(); }
  });
}
const F = { '/w/.git/HEAD': 'ref: refs/heads/main\n' };
test('FLD-02 transforms undo, typing in two chunks, save by Mod+S key', { timeout: 200000 }, async () => {
  await withFrame({ files: { ...F, '/w/X.md': '# One\n\nalpha\n\n# Two\n\nbeta\n' }, open: ['/w/X.md'] }, async (page) => {
    await page.evaluate(async () => { const s = window.__marxyHandle.panes().focused.content.store(); const sn = s.snapshot();
      await s.apply({ range: { file: sn.path, start: 7, end: 12 }, replacement: 'ALPHA', label: 'edit', baseVersion: sn.version }); });
    await page.evaluate(() => window.__marxyHandle.frame().left.show('transforms'));
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
    await page.waitForSelector('.cm-content'); await page.focus('.cm-content'); await page.keyboard.type('ONE '); await page.keyboard.press('End'); await page.keyboard.type('TWO');
    await page.locator('.marxy-drawer button[title^="Undo, and the patch"]').click();
    await page.getByText('Undo the last change to this file').click(); await page.waitForTimeout(800);
    console.log('FLD02 ' + JSON.stringify(await state(page)));
    await page.focus('.cm-content'); await page.keyboard.press('Control+s'); await page.waitForTimeout(800);
    console.log('FLD02 after Ctrl+S ' + JSON.stringify(await save(page, '/w/X.md').catch((e) => String(e))) + ' ' + JSON.stringify(await state(page)));
  });
});
for (const control of [false, true]) {
  test('FLD-03 search stage, control(focus typed pane)=' + control, { timeout: 200000 }, async () => {
    await withFrame({ files: { ...F, '/w/A.md': '# A\n\nthe colour red\n', '/w/B.md': '# B\n\nthe colour blue\n' }, open: ['/w/A.md', '/w/B.md'] }, async (page) => {
      await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.setMode('source'));
      await page.waitForSelector('.cm-content'); await page.focus('.cm-content'); await page.keyboard.type('TYPED ');
      if (!control) { const pt = await page.evaluate(() => { const r = window.__marxyHandle.panes().panes[1].article.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 60 }; }); await page.mouse.click(pt.x, pt.y); }
      console.log('FLD03 focused ' + await page.evaluate(() => window.__marxyHandle.panes().focused.slot));
      await page.evaluate(() => window.__marxyHandle.frame().left.show('search', { q: 'colour', scope: 'grep' }));
      await page.waitForFunction(() => /\d+ match/.test(document.querySelector('.marxy-drawer')?.textContent ?? ''));
      await page.locator('.marxy-drawer input').nth(1).fill('color');
      await page.locator('.marxy-drawer button', { hasText: /^Stage \d/ }).click(); await page.waitForTimeout(1000);
      console.log('FLD03 ' + JSON.stringify(await state(page)));
      console.log('FLD03 save ' + JSON.stringify(await save(page, '/w/A.md')));
    });
  });
}
test('FLD-04 changes page undo, then Save from the page bar', { timeout: 200000 }, async () => {
  await withFrame({ files: { ...F, '/w/A.md': '# A\n\nthe colour red\n\nsecond\n' }, open: ['/w/A.md'] }, async (page) => {
    await page.evaluate(async () => { const s = window.__marxyHandle.panes().focused.content.store(); const sn = s.snapshot();
      await s.apply({ range: { file: sn.path, start: 12, end: 18 }, replacement: 'COLOUR', label: 'edit', baseVersion: sn.version }); });
    await page.evaluate(async () => { const { runCommand } = await import('/src/frame/branches/run.ts'); await runCommand(window.__marxyHandle, 'changes.read'); });
    await page.waitForSelector('[data-marxy-changes-act="undo"]');
    await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.setMode('source'));
    await page.waitForSelector('.cm-content'); await page.focus('.cm-content'); await page.keyboard.type('ZZ ');
    await page.locator('[data-marxy-changes-act="undo"]').first().click(); await page.waitForTimeout(1000);
    console.log('FLD04 ' + JSON.stringify(await state(page)));
    console.log('FLD04 save ' + JSON.stringify(await save(page, '/w/A.md')));
  });
});
