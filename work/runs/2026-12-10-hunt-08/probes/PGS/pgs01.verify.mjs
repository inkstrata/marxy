// Verifier B: PGS-01. Keys are real (e, typing, Enter); the "outside change" is a store edit, as a reload from disk is.
export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# A\n\nOne.\n\nTwo.\n\nThree.\n\nFour.\n');
  await open(page, A);
  await page.waitForTimeout(600);
  const H = () => (window.__marxyHandle ?? window.marxy?.handle);
  await page.evaluate(async (a) => {
    const m = await import('/src/proposals/state.ts');
    m.setProposals({ ...m.proposalsNow(), notes: true });
    (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 4, l1: 5, key: 'Two.', text: 'on two' }]);
  }, A);
  const notes = () => page.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).map((n) => `${n.l0}-${n.l1}:${n.key}:${n.text}`), A);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  await page.evaluate(`${hnd}.frame().left.show('notes', undefined, false)`);
  await page.waitForSelector('.marxy-drawer [data-marxy-left-row^="n|"]', { timeout: 10000 });
  await page.evaluate(`${hnd}.frame().left.focusPanel()`);
  await page.keyboard.press('Home');
  for (let i = 0; i < 5; i++) { const c = await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c?.startsWith('n|')) break; await page.keyboard.press('j'); }
  await page.keyboard.press('e');
  await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.value === 'on two', null, { timeout: 10000 });
  await page.keyboard.type(' EDITED');
  console.log('typed; field =', await page.evaluate(() => document.activeElement.value));
  await page.evaluate(`${hnd}.panes().focused.content.store().apply({ range: { start: 0, end: 0 }, replacement: 'New top\\n\\n', label: 'x' })`);
  await page.waitForTimeout(400);
  console.log('after outside change: notes', await notes(), '| field', await page.evaluate(() => document.activeElement?.tagName + ':' + document.activeElement?.value), '| label', await page.evaluate(() => document.querySelector('.marxy-drawer [data-marxy-left=notes]')?.textContent.match(/Note on [^ ]*/)?.[0]));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  console.log('after Enter: notes', await notes());
  console.log('status', await page.evaluate(() => [...document.querySelectorAll('[role=status],.marxy-say,.marxy-status')].map((e) => e.textContent).join('|')));
  // control: same without an outside change
  await page.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 6, l1: 7, key: 'Two.', text: 'ctl' }]), A);
  await page.waitForTimeout(300);
  await page.evaluate(`${hnd}.frame().left.focusPanel()`);
  await page.keyboard.press('Home');
  for (let i = 0; i < 5; i++) { const c = await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c?.startsWith('n|')) break; await page.keyboard.press('j'); }
  await page.keyboard.press('e');
  await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.value === 'ctl', null, { timeout: 10000 });
  await page.keyboard.type(' OK');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('control (no change): notes', await notes());
};
