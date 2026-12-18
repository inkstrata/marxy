// Shared wait for a page to stop reflowing.
// Idle-time typesetting and grid passes keep moving blocks after `ready`, so a scroll position or
// a measurement taken mid-reflow can name a block the settled page no longer has there. The page is
// settled once document scrollHeight has held still across sixty consecutive painted frames (about a second).
// Same rule as the inline settle() in source-mode-shell.test.mjs.
export async function settle(page) {
  await page.evaluate(() => new Promise((done) => {
    let last = -1;
    let still = 0;
    const tick = () => {
      const h = document.documentElement.scrollHeight;
      if (h === last) still++;
      else { still = 0; last = h; }
      if (still >= 60) done();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
}
