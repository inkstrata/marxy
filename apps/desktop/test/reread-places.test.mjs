// Read as (a reread) of a file open in both panes: each pane keeps its own place. positions.json keeps one place per file,
// the focused pane's, so the other pane used to be moved to it. Booted over the memory shell (test/support/two-pane.mjs).
import { after } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { assert, test, untilSettled, withPanes } from './support/split-same.mjs';

after(() => closeHarness());

// Many short blocks, so two places are told apart by block.
const long = `# Long\n\n${Array.from({ length: 120 }, (_, i) => `Paragraph ${i} of the long file, with a few words so it takes a line or two.`).join('\n\n')}\n`;

// Where the pane reads: the block on the reading line in Rendered, the line there in Source.
const place = (page, slot) =>
  page.evaluate((s) => {
    const view = window.__marxyHandle.panes().panes[s].view;
    const { byteOffset } = view.position();
    if (view.mode === 'source') return byteOffset;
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

/** Both panes on `file`, scrolled apart with the other pane first and the focused one (0) last: a wheel focuses the pane
 * under it, so positions.json then holds pane 0's place and pane 1's own place differs from it. */
async function rereadKeepsPlaces(page, mode) {
  await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2 && window.__marxyHandle.panes().panes[1].path() !== null);
  if (mode === 'source') await page.evaluate(() => Promise.all(window.__marxyHandle.panes().panes.map((p) => p.view.showSource(0))));
  await page.waitForFunction((m) => window.__marxyHandle.panes().panes.every((p) => p.view.mode === m), mode);
  await wheel(page, 1, 200);
  await wheel(page, 0, 2500);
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
  // Source lands a byte on a line of its own, a paragraph or so from the line it was read at; the writer's place is thousands away.
  const near = (got, want) => Math.abs(got - want) <= (mode === 'source' ? 200 : 0);
  const [nowLeft, nowRight] = [await place(page, 0), await place(page, 1)];
  assert.ok(near(nowLeft, left), `the focused pane stays where it was (${nowLeft}, was ${left})`);
  assert.ok(near(nowRight, right), `the other pane stays where it was (${nowRight}, was ${right})`);
  assert.deepEqual(await page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.view.mode)), [mode, mode], 'both panes stay in their mode');
}

test('a reread of a file open in both panes leaves each pane at its own place', async () => {
  await withPanes(['/r/long.md', '/r/long.md'], (page) => rereadKeepsPlaces(page, 'rendered'), { extra: { '/r/long.md': long } });
});

test('a reread of a file open in both panes kept in Source leaves each pane at its own place', async () => {
  await withPanes(['/r/long.md', '/r/long.md'], (page) => rereadKeepsPlaces(page, 'source'), { extra: { '/r/long.md': long } });
});
