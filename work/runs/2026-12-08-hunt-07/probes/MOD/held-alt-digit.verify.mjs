import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const FILES = { '/r/notes.md': '# Notes\n\nThe notes file.\n\n## Scope\n\nWhat is in scope.\n' };
const pressed = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-rail .marxy-l-rb[aria-pressed="true"]')].map((b) => b.dataset.marxyLeft).join(',') || '-');
test('synthetic repeat events', async () => {
  await withFrame({ files: FILES, open: ['/r/notes.md'] }, async (page) => {
    const fire = (repeat) => page.evaluate((repeat) => { document.activeElement?.blur?.(); const t = document.body; t.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', altKey: true, repeat, bubbles: true, cancelable: true })); }, repeat);
    const seen = [await pressed(page)];
    await fire(false); await page.waitForTimeout(300); seen.push(await pressed(page));
    for (let i = 0; i < 4; i++) { await fire(true); await page.waitForTimeout(300); seen.push(await pressed(page)); }
    console.log('SYNTH', seen.join(' | '));
    await fire(false); await page.waitForTimeout(300); console.log('SYNTH after a fresh press', await pressed(page));
  });
});
