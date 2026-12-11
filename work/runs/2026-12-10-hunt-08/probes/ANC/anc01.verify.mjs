// Verifier M: ANC-01. The real Outline move (applyOutlineAction 'move-up' on "# B", one store.apply), then undo; plus a note below the moved pair as control.
export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# A\n\nalpha one\n\n# B\n\nbeta one\nbeta two\n\n# C\n\ngamma\n');
  await open(page, A);
  await page.waitForTimeout(600);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  await page.evaluate(async (a) => {
    const m = await import('/src/proposals/state.ts'); m.setProposals({ ...m.proposalsNow(), notes: true });
    (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 6, l1: 7, key: 'beta one', text: 'on beta' }, { l0: 10, l1: 11, key: 'gamma', text: 'on gamma' }]);
  }, A);
  const notes = () => page.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).map((n) => `${n.l0}-${n.l1}:${n.key}:${n.text}`), A);
  const text = () => page.evaluate(`${hnd}.panes().focused.content.store().snapshot().buffer.text.split('\\n').join('|')`);
  console.log('start', await notes());
  const r = await page.evaluate(async () => {
    const h = window.__marxyHandle ?? window.marxy.handle;
    const store = h.panes().focused.content.store();
    const o = await import('/src/frame/model/outline.ts');
    const start = store.snapshot().buffer.text.indexOf('# B');
    const res = await o.applyOutlineAction(store, new TextEncoder().encode(store.snapshot().buffer.text.slice(0, start)).length, 'move-up');
    return JSON.stringify(res);
  });
  await page.waitForTimeout(400);
  console.log('move result', r); console.log('text', await text());
  console.log('after move', await notes());
  await page.evaluate(`${hnd}.panes().focused.content.store().undo()`);
  await page.waitForTimeout(400);
  console.log('after undo', await notes());
};
