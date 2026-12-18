// The reader scrolls the launch's page while its stored place is still being read: does the stored place win over the newer scroll?
import { test } from 'node:test';
import { inFreshPage, until } from '../../../../../apps/desktop/test/support/kit.mjs';
import { bootTwoPanes } from '../../../../../apps/desktop/test/support/two-pane.mjs';

const sentence = (n) => `Sentence ${n} of a page that is long enough for a heading far down it to need a scroll to reach, with some words to spare.`;
test('launch: verify run', { timeout: 200_000 }, async () => {
  const parts = Array.from({ length: 9000 }, (_, n) => (n % 40 === 0 ? `## Part ${n}` : `${sentence(n)} ${sentence(n + 1)} ${sentence(n + 2)}`));
  const here = `# Top\n\n${parts.join('\n\n')}\n`;
  const byteOffset = new TextEncoder().encode(here.slice(0, here.indexOf('## Part 4000\n'))).length;
  const positions = `${JSON.stringify({ version: 1, positions: { '/r/here.md': { byteOffset, fraction: 0, mode: 'rendered', at: 1 } } }, null, 2)}\n`;
  await inFreshPage({ viewport: { width: 1280, height: 900 } }, async (page) => {
    await page.addInitScript(() => {
      window.__log = [];
      const t0 = performance.now();
      let done = false;
      window.addEventListener("scroll",()=>{const y=Math.round(document.scrollingElement.scrollTop); const L=window.__log; if(L.length<14) L.push(["scroll",Math.round(performance.now()-t0),y]);},true);
      const watch = new MutationObserver(() => {
        const p = document.querySelector('#doc > p');
        if (!p || done) return;
        done = true; watch.disconnect();
        setTimeout(() => {
          const s = document.scrollingElement; const before = s.scrollTop;
          s.scrollTop = 700; window.dispatchEvent(new WheelEvent("wheel",{deltaY:700,bubbles:true})); window.__log.push(['reader scrolled', Math.round(performance.now()-t0), before, s.scrollTop]);
        }, 150);
      });
      watch.observe(document, { childList: true, subtree: true });
    });
    await bootTwoPanes(page, { files: { '/r/here.md': here, '/data/positions.json': positions }, open: ['/r/here.md'] });
    const rows = [];
    const t0 = Date.now();
    while (Date.now() - t0 < 12000) {
      rows.push(await page.evaluate(() => [Math.round(document.scrollingElement.scrollTop), window.marxy?.handle?.sourceHarness?.()?.byteOffset ?? window.__marxyHandle.sourceHarness()?.byteOffset]));
      await page.waitForTimeout(500);
    }
    console.log('stored byte', byteOffset, JSON.stringify(await page.evaluate(() => window.__log)));
    console.log(rows.map((r) => r.join('/')).join(' '));
  });
});
