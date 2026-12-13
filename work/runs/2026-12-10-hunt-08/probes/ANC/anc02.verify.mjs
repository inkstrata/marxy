// Verifier M: ANC-02 (tray piece edit by index), ANC-04 (scratch notes), ANC-05 (piece lines). Keys are real; the tray change is the tray module's own dropPiece/movePiece, which the tray tab's Remove and the panel's `d` call.
export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# A\n\nOne.\n\nTwo.\n');
  await open(page, A);
  await page.waitForTimeout(600);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  await page.evaluate(async () => { const m = await import('/src/proposals/state.ts'); m.setProposals({ ...m.proposalsNow(), notes: true }); });
  const pieces = () => page.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((x) => `${x.first}:${x.text}|${x.note}`));
  async function startEdit(idx, label) {
    await page.evaluate(async () => { const t = await import('/src/tray/tray.ts'); t.clearTray(); for (const n of ['one', 'two', 'three']) t.collect({ path: '/r/a.md', first: 1, last: 1, text: n, note: '' }); });
    await page.evaluate(`${hnd}.frame().left.show('notes', undefined, false)`);
    await page.waitForSelector('.marxy-drawer [data-marxy-left-row^="t|"]');
    await page.evaluate(`${hnd}.frame().left.focusPanel()`);
    await page.keyboard.press('Home');
    for (let i = 0; i < 12; i++) { const c = await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c === `t|${idx}`) break; await page.keyboard.press('j'); }
    await page.keyboard.press('e');
    await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT', null, { timeout: 10000 });
    await page.keyboard.type(label);
  }
  // 1: field on piece 2 of 3, first piece dropped, Enter
  await startEdit(1, 'NOTE FOR TWO');
  await page.evaluate(async () => (await import('/src/tray/tray.ts')).dropPiece(0));
  await page.waitForTimeout(300);
  console.log('A1 label', await page.evaluate(() => document.querySelector('.marxy-drawer')?.textContent.match(/Note on piece \d/)?.[0]));
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('A1 pieces', await pieces());
  // 2: control, no change
  await startEdit(1, 'NOTE FOR TWO');
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('A2 control pieces', await pieces());
  // 3: field on last piece, piece 0 dropped twice
  await startEdit(2, 'NOTE FOR THREE');
  await page.evaluate(async () => { const t = await import('/src/tray/tray.ts'); t.dropPiece(0); t.dropPiece(0); });
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('A3 pieces (one left)', await pieces());
  // 4: reorder under the field
  await startEdit(0, 'NOTE FOR ONE');
  await page.evaluate(async () => (await import('/src/tray/tray.ts')).movePiece(0, 1));
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('A4 pieces after move', await pieces());

  // ANC-05: piece lines after an edit above
  await page.evaluate(async () => { const t = await import('/src/tray/tray.ts'); t.clearTray(); });
  await page.evaluate(`${hnd}.panes().focused.content.store().apply({ range: { start: 0, end: 0 }, replacement: 'x\\ny\\n', label: 'x' })`);
  await page.waitForTimeout(200);
  console.log('B0 text now', JSON.stringify(await page.evaluate(`${hnd}.panes().focused.content.store().snapshot().buffer.text`)));
  // collect Two. at its real line (5 before inserting -> piece taken first), then insert above
  await page.evaluate(`${hnd}.panes().focused.content.store().undo()`);
  await page.waitForTimeout(200);
  await page.evaluate(async () => { (await import('/src/tray/tray.ts')).collect({ path: '/r/a.md', first: 5, last: 5, text: 'Two.', note: '' }); });
  await page.evaluate(`${hnd}.panes().focused.content.store().apply({ range: { start: 0, end: 0 }, replacement: 'x\\ny\\n', label: 'x' })`);
  await page.waitForTimeout(400);
  console.log('B1 piece after edit above', await pieces());
  console.log('B1 Two. is now on line', await page.evaluate(`${hnd}.panes().focused.content.store().snapshot().buffer.text.split('\\n').indexOf('Two.') + 1`));
  console.log('B1 reference', await page.evaluate(async () => { const m = await import('/src/tray/markdown.ts'); const t = await import('/src/tray/tray.ts'); return m.pieceRef(t.trayPieces()[0]); }));

  // ANC-04: scratch notes after close
  console.log('C openScratch ->', await page.evaluate(`${hnd}.openScratch('hello\\nworld\\n')`));
  await page.waitForTimeout(500);
  await page.waitForTimeout(800);
  console.log('C panes', await page.evaluate(`(()=>{const ps=${hnd}.panes(); return JSON.stringify({f:ps.focused.path(), all:(ps.panes??[]).map(x=>x.path?.())})})()`), 'title', await page.title());
  const sp = await page.evaluate(`${hnd}.panes().focused.path()`);
  await page.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 1, l1: 2, key: 'world', text: 'scratch note' }]), sp);
  await page.keyboard.press('Alt+w'); await page.waitForTimeout(700);
  console.log('C scratch path', sp, '| after close focused', await page.evaluate(`${hnd}.panes().focused.path()`), '| notes map', await page.evaluate(async () => [...(await import('/src/notes/store.ts')).allNotes()].map(([k, v]) => k + ':' + v.length)));
  await page.evaluate(`${hnd}.frame().left.show('notes', undefined, false)`);
  await page.waitForTimeout(500);
  console.log('C panel rows', await page.evaluate(() => [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row]')].map((r) => r.dataset.marxyLeftRow)));
};
