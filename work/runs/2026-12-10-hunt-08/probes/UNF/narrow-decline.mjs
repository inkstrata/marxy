// Typed (unfolded) Source in the pane that a narrowing would give back; the reader declines; then saves. Is the question asked again (docs: "asked again once the unsaved document is saved")?
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(400);
  await page.evaluate(async () => { await window.marxy.handle.toggleMode(); window.marxy.handle.focusSource(); });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.click('.cm-content'); await page.keyboard.press('Control+Home');
  await page.keyboard.type('TYPED ', { delay: 40 });
  await page.evaluate(async () => { const ps = window.marxy.handle.panes(); await ps.openIn('other', '/demo/plans/pg16-upgrade-plan.md'); ps.focus(ps.panes[1]); });
  await page.waitForTimeout(600);
  const info = () => page.evaluate(() => ({ n: window.marxy.handle.panes().panes.length, w: innerWidth, unfolded: window.marxy.handle.panes().panes.map((p) => p.view.sourceHasUnfoldedEdits()), notices: [...document.querySelectorAll('.marxy-notice')].map((n) => n.innerText.replace(/\s+/g, ' ').slice(0, 160)) }));
  console.log('SPLIT', JSON.stringify(await info()));
  await page.setViewportSize({ width: 620, height: 800 });
  await page.waitForTimeout(1200);
  console.log('NARROW', JSON.stringify(await info()));
  const btns = await page.evaluate(() => [...document.querySelectorAll('.marxy-notice button')].map((b) => b.textContent));
  console.log('BUTTONS', JSON.stringify(btns));
  const dismiss = page.locator('.marxy-notice button', { hasText: /Cancel|Keep|Stay|Not now|Dismiss/i }).first();
  if (await dismiss.count()) { await dismiss.click(); } else await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  console.log('DECLINED', JSON.stringify(await info()));
  // save the typed document
  await page.evaluate(async () => { const ps = window.marxy.handle.panes(); ps.focus(ps.panes[0]); });
  await page.keyboard.press('Control+s'); await page.waitForTimeout(1500);
  console.log('SAVED', JSON.stringify(await info()), 'dirty', await page.evaluate(() => window.marxy.handle.panes().panes[0]?.content.store()?.snapshot().dirty));
};
