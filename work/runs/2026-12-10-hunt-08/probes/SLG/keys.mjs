export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# T\n\n## A\n\nx\n\n## A\n\ny\n\n## A 2\n\nz\n\n## Title {#custom}\n\n## 😀\n\n## ☕\n\n## 日本\n');
  await open(page, A);
  await page.waitForTimeout(800);
  const r = await page.evaluate(async () => {
    const h = window.__marxyHandle ?? window.marxy.handle;
    const snap = h.panes().focused.content.store().snapshot();
    const om = await import('/src/frame/model/outline.ts');
    const dm = await import('/src/left/doc-model.ts');
    const model = om.outlineModelFor(snap.ast, snap.buffer);
    const heads = model.rows.filter((r) => r.kind === 'heading'); const rows = dm.sectionRows(heads.map((x) => ({ text: x.text, level: x.level, start: x.start, end: x.end, words: x.words })));
    return rows.map((x) => x.key + ' | ' + x.text);
  });
  console.log(JSON.stringify(r, null, 1));
};
