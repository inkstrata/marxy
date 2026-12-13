export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  const md = ['# A', '', '## A', '', '## A 2', '', '## Café ☕ Über', '', '## 日本語 見出し', '', '## Title {#custom}', '', '## Custom', '', '## marxy-x', '', '## Marxy-X {#marxy-y}', '', '## `code` *em* [link](u) text', '', '## 😀', '', '## 😀', '', '## a_b-c  d', '', '## C++ & C#', '', '> ## quoted', '', '- ## listed', ''].join('\n');
  await plantText(page, A, md);
  await open(page, A);
  await page.waitForTimeout(800);
  const r = await page.evaluate(async () => {
    const h = window.__marxyHandle ?? window.marxy.handle;
    const store = h.panes().focused.content.store();
    const snap = store.snapshot();
    const hi = await import('/@fs/D:/Dev/marxy-wt/hunt-08/packages/core/src/render/heading-ids.ts').catch(() => import('@marxy/core/src/render/heading-ids.ts'));
    const core = [...hi.headingIdsForDocument(snap.ast)].map(([k, v]) => k + '=' + v);
    const dom = [...document.querySelectorAll('#doc h1,#doc h2,#doc h3,#doc h4')].map((e) => e.textContent + ' => #' + e.id);
    const om = await import('/src/frame/model/outline.ts');
    const dm = await import('/src/left/doc-model.ts');
    const model = om.outlineModelFor(snap.ast, snap.buffer);
    return { core, dom, model: Object.keys(model), };
  });
  console.log(JSON.stringify(r, null, 1));
};
