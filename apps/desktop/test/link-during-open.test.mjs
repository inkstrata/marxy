// A link followed on a page while its open is still landing: the open was asked to land on one place (a stored place, a
// byte it was given), the reader follows a same-page link as soon as the first screens are in, before the open has
// finished, and the link's heading is where the page ends up. The open's own landing comes at its end and is the older
// of the two. WebKit, over the shipped skeleton and the memory shell.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { quiet, skip, until, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 200_000 }, fn);

const sentence = (n) => `Sentence ${n} of a page that is long enough for a heading far down it to need a scroll to reach.`;

test('a same-page link followed while the page is opening at a place lands on its heading, not on the place the open asked for', async () => {
  const parts = Array.from({ length: 400 }, (_, n) => (n === 300 ? '## Far heading' : n % 40 === 0 ? `## Part ${n}` : `${sentence(n)} ${sentence(n + 1)}`));
  const here = `[to the far heading](#far-heading)\n\n${parts.join('\n\n')}\n`;
  // The place the open is asked for: well above the heading, a screen and more from it.
  const at = new TextEncoder().encode(here.slice(0, here.indexOf('## Part 120\n'))).length;
  await withApp({ files: { '/r/start.md': '# Start\n', '/r/here.md': here }, open: ['/r/start.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    const clicked = await page.evaluate(async (at) => {
      const handle = window.__marxyHandle;
      const doc = document.getElementById('doc');
      let clicked = false;
      // The link is followed the moment it is in the page: the open has put in its first screens and not yet landed.
      const watch = new MutationObserver(() => {
        const link = doc.querySelector('a[href="#far-heading"]');
        if (!link || clicked) return;
        clicked = true;
        watch.disconnect();
        link.click();
      });
      watch.observe(doc, { childList: true, subtree: true });
      await handle.open('/r/here.md', { at });
      watch.disconnect();
      return clicked;
    }, at);
    assert.ok(clicked, 'the link was followed while the page opened');
    const offLine = () => page.evaluate(() => {
      const view = window.__marxyHandle.panes().panes[0].view;
      const h = [...document.querySelectorAll('#doc > h2')].find((e) => e.textContent === 'Far heading');
      const line = 0.4 * view.scroller.clientHeight;
      const box = h?.getBoundingClientRect();
      return box ? Math.max(0, box.top - line, line - box.bottom) : null;
    });
    await until(page, () => {
      const view = window.__marxyHandle.panes().panes[0].view;
      const h = [...document.querySelectorAll('#doc > h2')].find((e) => e.textContent === 'Far heading');
      const box = h?.getBoundingClientRect();
      const line = 0.4 * view.scroller.clientHeight;
      return box !== undefined && box.top - 30 <= line && line <= box.bottom + 30;
    }, undefined, { timeout: 20_000 }).catch(async () => assert.fail(`the heading is ${await offLine()} px off the reading line`));
    // Once the page is whole and set, the heading is still where the link put it: nothing put the open's place back after.
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    await quiet(page);
    const off = await offLine();
    assert.ok(off !== null && off <= 30, `once the page is set, the heading is ${off} px off the reading line`);
  });
});
