import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame, rowOf, pathsShown } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md';
const TXT = '# A\n\nOne.\n\nTwo.\n\nThree.\n';
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
const notes = (p) => p.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).map((n) => `${n.l0}-${n.l1}:${n.key}`), A);
test('P14 external change then undo-less reload; note on Two.', async () => {
  await withFrame({ files: { [A]: TXT }, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 4, l1: 5, key: 'Two.', text: 'n' }]), A);
    await p.evaluate(async (a) => { const s = window.__marxyHandle.shell; await s.writeFileAtomic(a, new TextEncoder().encode('Intro\n\n# A\n\nOne.\n\nTwo.\n\nThree.\n')); s.emit([{ kind: 'modified', path: a }]); }, A);
    await p.waitForTimeout(1500);
    console.log('after external insert', await notes(p));
    // delete 'Two.' externally: note falls back
    await p.evaluate(async (a) => { const s = window.__marxyHandle.shell; await s.writeFileAtomic(a, new TextEncoder().encode('Intro\n\n# A\n\nOne.\n\nThree.\n')); s.emit([{ kind: 'modified', path: a }]); }, A);
    await p.waitForTimeout(1500);
    console.log('after external delete', await notes(p));
    // put it back
    await p.evaluate(async (a) => { const s = window.__marxyHandle.shell; await s.writeFileAtomic(a, new TextEncoder().encode('Intro\n\n# A\n\nOne.\n\nTwo.\n\nThree.\n')); s.emit([{ kind: 'modified', path: a }]); }, A);
    await p.waitForTimeout(1500);
    console.log('after external restore', await notes(p));
  });
});
test('P15 two edits in one transaction: replace first line text duplicated keys', async () => {
  await withFrame({ files: { [A]: '- item\n- item\n- item\n' }, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 1, l1: 2, key: '- item', text: 'second' }]), A);
    // insert a line before first
    await p.evaluate(() => window.__marxyHandle.panes().focused.content.store().apply({ range: { start: 0, end: 0 }, replacement: '- item\n', label: 'x' }));
    await p.waitForTimeout(400);
    console.log('after insert identical line at top', await notes(p));
    await p.evaluate(() => window.__marxyHandle.panes().focused.content.store().undo());
    await p.waitForTimeout(400);
    console.log('after undo', await notes(p));
  });
});
