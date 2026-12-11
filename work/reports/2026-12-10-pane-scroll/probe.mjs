// A wheel over an open rail panel: does it scroll the panel, or the page behind it? The drawer is open at boot (Places);
// Alt+N switches it to panel N without closing it (Alt+1 is Places, already open, so it is not pressed). A planted file
// with 300 headings makes the Outline long enough to scroll. For each panel: one wheel gesture from the panel's top,
// then a fresh gesture from the panel's end, and the page's and the panel's scrollTop around each.
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.setViewportSize({ width: 1400, height: 900 });
  let md = '# Long\n\n';
  for (let i = 1; i <= 300; i++) md += `## Heading ${i}\n\nParagraph ${i} with a few words so the page is long.\n\n`;
  await plantText(page, '/demo/long.md', md);
  await open(page, '/demo/long.md');
  await page.waitForTimeout(1500);
  const state = () => page.evaluate(() => {
    const se = document.scrollingElement; const b = document.querySelector('.marxy-l-body');
    const r = b?.getBoundingClientRect(); const pt = r ? [r.left + r.width / 2, r.top + Math.min(r.height / 2, 200)] : null;
    const top = pt ? document.elementFromPoint(...pt) : null;
    return { page: Math.round(se.scrollTop), body: b ? Math.round(b.scrollTop) : null, bodyMax: b ? b.scrollHeight - b.clientHeight : null,
      name: document.querySelector('.marxy-drawer h2, .marxy-l-head h2, [class*=drawer] h2, [class*=l-top] h2')?.textContent?.trim() ?? document.querySelector('.marxy-l-body')?.parentElement?.querySelector('h2, h3')?.textContent?.trim() ?? '?', pt, onPanel: !!(b && top && b.contains(top)) };
  });
  const reset = () => page.evaluate(() => { document.scrollingElement.scrollTop = 0; const b = document.querySelector('.marxy-l-body'); if (b) b.scrollTop = 0; });
  for (let n = 1; n <= 9; n++) {
    if (n > 1) { await page.keyboard.press(`Alt+${n}`); await page.waitForTimeout(700); }
    await reset(); await page.waitForTimeout(150);
    const s0 = await state();
    if (!s0.pt || !s0.onPanel) { console.log(`panel ${n}: no open panel under the pointer`); continue; }
    await page.mouse.move(...s0.pt);
    await page.mouse.wheel(0, 300); await page.waitForTimeout(500);
    const s1 = await state();
    await page.evaluate(() => { const b = document.querySelector('.marxy-l-body'); b.scrollTop = b.scrollHeight; });
    await page.waitForTimeout(600); // a new gesture, past the wheel latching gap
    const s2 = await state();
    await page.mouse.wheel(0, 300); await page.waitForTimeout(500);
    const s3 = await state();
    console.log(`panel ${n} (${s0.name}), panel can scroll ${s0.bodyMax}px: from its top, page ${s0.page}->${s1.page} panel ${s0.body}->${s1.body}; from its end, page ${s2.page}->${s3.page} panel ${s2.body}->${s3.body}`);
  }
};
