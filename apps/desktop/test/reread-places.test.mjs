// Read as (a reread) of a file open in both panes: each pane keeps its own place. positions.json keeps one place per file,
// the focused pane's, so the other pane used to be moved to it. Booted over the memory shell (test/support/two-pane.mjs).
import { after } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { assert, focusPane, test, untilSettled, withPanes } from './support/split-same.mjs';

after(() => closeHarness());

// Many short blocks, so two places are told apart by block.
const long = `# Long\n\n${Array.from({ length: 120 }, (_, i) => `Paragraph ${i} of the long file, with a few words so it takes a line or two.`).join('\n\n')}\n`;

const place = (page, slot) =>
  page.evaluate((s) => {
    const view = window.__marxyHandle.panes().panes[s].view;
    const { byteOffset } = view.position();
    let block = 0;
    for (const b of view.blocks()) if (b.start <= byteOffset) block = b.start;
    return block;
  }, slot);

async function wheel(page, slot, deltaY) {
  const box = await page.evaluate((s) => {
    const r = window.__marxyHandle.panes().panes[s].host.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, slot);
  await page.mouse.move(box.x, box.y);
  await page.mouse.wheel(0, deltaY);
  await untilSettled(page);
}

test('a reread of a file open in both panes leaves each pane at its own place', async () => {
  await withPanes(['/r/long.md', '/r/long.md'], async (page) => {
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2 && window.__marxyHandle.panes().panes[1].path() !== null);
    await wheel(page, 0, 2500);
    await wheel(page, 1, 200);
    await focusPane(page, 0);
    await untilSettled(page);
    const left = await place(page, 0);
    const right = await place(page, 1);
    assert.notEqual(left, right, 'the panes were scrolled apart');
    await page.evaluate(async () => {
      const { reopen } = await import('/src/read-as/reopen.ts');
      const handle = window.__marxyHandle;
      await reopen(handle, handle.panes().focused.path());
    });
    await untilSettled(page);
    assert.equal(await place(page, 0), left, 'the focused pane stays where it was');
    assert.equal(await place(page, 1), right, 'the other pane stays where it was');
  }, { extra: { '/r/long.md': long } });
});
