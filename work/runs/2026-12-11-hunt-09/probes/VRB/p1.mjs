import { setup, bytes, ver, sel, menu, pick, show } from './lib.mjs';
export default async ({ boot, plantText, open }) => {
  const page = await boot();
  const cases = {
    ol: ['1. a\n1. b\n   - x\n1. c\n\ntail\n', '1. a', 'Renumber list'],
    ol9: ['9. a\n9. b\n9. c\n\ntail\n', '9. a', 'Renumber list'],
    loose: ['- a\n\n- b\n- c\n\ntail\n', '- a', 'Sort list items'],
    task: ['- [ ] a\n- [x] b\n\ntail\n', '- [ ] a', 'Toggle task'],
    tbl: ['| a | b |\n|---|---|\n| long cell | x |\n\ntail\n', '| a', 'Align table pipes'],
    json: ['```json\n{"a":1,"b":[1,2]}\n```\n\ntail\n', '```json', 'Format JSON'],
    yaml: ['```yaml\na:   1\nb:\n    - x\n```\n\ntail\n', '```yaml', 'Format YAML'],
    fm: ['---\ntitle: x\n---\n\n# H\n\ntext\n', '---', null],
    quote: ['> a\n> b\n\n> c\n', '> a', null],
  };
  for (const [name, [text, needle, verb]] of Object.entries(cases)) {
    await setup(page, plantText, open, `${name}.md`, text);
    await sel(page, text, needle);
    const items = await menu(page);
    console.log(name, 'menu:', show(items));
    if (verb) {
      const v0 = await ver(page);
      const ok = await pick(page, verb);
      const after = await bytes(page);
      const v1 = await ver(page);
      console.log(name, verb, ok, 'steps', v1 - v0, show(after));
      await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
      const un = await bytes(page);
      console.log(name, 'undo restores', un === text, show(un), 'ver', (await ver(page)) - v0);
    } else await page.keyboard.press('Escape');
  }
};
