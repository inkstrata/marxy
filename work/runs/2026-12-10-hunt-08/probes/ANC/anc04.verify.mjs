// Verifier M: ANC-04. A scratch document's note after its tab closes. No edits to a.md first (a dirty document makes openScratch wait on a prompt).
export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# A\n\nOne.\n');
  await open(page, A);
  await page.waitForTimeout(600);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  await page.evaluate(async () => { const m = await import('/src/proposals/state.ts'); m.setProposals({ ...m.proposalsNow(), notes: true }); });
  await page.evaluate(`${hnd}.openScratch('hello\\nworld\\n')`);
  await page.waitForTimeout(800);
  const sp = await page.evaluate(`${hnd}.panes().focused.path()`);
  console.log('scratch path', sp);
  await page.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 1, l1: 2, key: 'world', text: 'scratch note' }]), sp);
  await page.keyboard.press('Alt+w'); await page.waitForTimeout(800);
  console.log('after close focused', await page.evaluate(`${hnd}.panes().focused.path()`), '| notes', await page.evaluate(async () => [...(await import('/src/notes/store.ts')).allNotes()].map(([k, v]) => k + ':' + v.length)));
  await page.evaluate(`${hnd}.frame().left.show('notes', undefined, false)`);
  await page.waitForTimeout(500);
  console.log('panel rows', await page.evaluate(() => [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row]')].map((r) => r.dataset.marxyLeftRow + '|' + r.textContent.slice(0, 40))));
  await page.locator('.marxy-drawer [data-marxy-left-row^="n|untitled"]').first().click();
  await page.waitForTimeout(1500);
  console.log('after click: focused', await page.evaluate(`${hnd}.panes().focused.path()`), 'text', JSON.stringify(await page.evaluate(`${hnd}.panes().focused.content.store()?.snapshot().buffer.text ?? null`)), 'title', await page.title());
  console.log('notes after', await page.evaluate(async () => [...(await import('/src/notes/store.ts')).allNotes()].map(([k, v]) => k + ':' + v.map((n) => n.l0 + '-' + n.l1 + ':' + n.key))));
};
