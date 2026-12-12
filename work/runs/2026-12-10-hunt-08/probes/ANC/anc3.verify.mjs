import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md';
const FILES = { [A]: '# A\n\n- a\n- b\n- c\n- d\n- e\n- f\n' };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
const notes = (p) => p.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).map((n) => `${n.l0}-${n.l1}:${n.key}:${n.text}`), A);
async function setup(p) {
  await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 4, l1: 5, key: '- c', text: 'on c' }, { l0: 5, l1: 6, key: '- d', text: 'on d' }, { l0: 6, l1: 7, key: '- e', text: 'on e' }]), A);
  // delete c and d AND e in one edit: all three clamp onto one line
  await p.evaluate(() => { const s = window.__marxyHandle.panes().focused.content.store(); const t = s.snapshot().buffer.text; return s.apply({ range: { start: t.indexOf('- c'), end: t.indexOf('- f') }, replacement: '', label: 'x' }); });
  await p.waitForTimeout(500);
}
for (const mode of ['click+leave', 'click+escape', 'click+type-same+ctrl-enter']) {
  test('V3 ' + mode, async () => {
    await withFrame({ files: FILES, open: [A], config: ON, viewport: { width: 1700, height: 1000 } }, async (p) => {
      await setup(p);
      console.log(mode, 'before', await notes(p));
      await p.locator('[data-marxy-mnote]').first().click();
      await p.waitForTimeout(200);
      if (mode === 'click+escape') await p.keyboard.press('Escape');
      else if (mode.startsWith('click+type')) await p.keyboard.press('Control+Enter');
      else await p.mouse.click(5, 5);
      await p.waitForTimeout(500);
      console.log(mode, 'after', await notes(p));
    });
  });
}
