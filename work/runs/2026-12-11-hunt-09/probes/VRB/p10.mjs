import { setup, bytes, ver, sel, menu, pick, show } from './lib.mjs';
export default async ({ boot, plantText, open }) => {
  const T = '- [ ] a\n\n  second para\n\n  - [x] sub\n- [ ] b\n';
  const cases = [['into-item', ['l']], ['into-item-2', ['l', 'j']], ['into-item-3', ['l', 'j', 'j']], ['list-level', ['h']]];
  for (const [name, nav] of cases) {
    const page = await boot();
    await setup(page, plantText, open, `${name}.md`, T);
    await sel(page, T, '- [ ] a');
    for (const k of nav) { await page.keyboard.press(k); await page.waitForTimeout(200); }
    const s = await page.evaluate(() => { const x = window.marxy.handle.selection.state().selection; const n = x.node ?? x.heading; return x.kind + ':' + n?.type + '@' + n?.src.start + '-' + n?.src.end; });
    const items = await menu(page);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const v0 = await ver(page);
    await page.keyboard.press('t'); await page.waitForTimeout(500);
    const a = await bytes(page);
    console.log(`${name} [${s}] menuHasToggle=${items.includes('Toggle task')} t -> changed=${a !== T} ${a !== T ? show(a) : ''}`);
  }
};
