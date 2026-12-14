// Marxy's own pages place their column where the reader's Column setting places a document's: a page of the app's own
// (the tray) and the changes page's bar, at 1920 px, with `data-marxy-column` on the root set to each value and with none
// (centred, as before). Each box's lead is checked against the setting's rule worked out from the box's own room:
// Offset min(free/2, clamp(2.5em, free/5, 8em)), Left min(free/2, 2.5em), Centred free/2. Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const VIEWPORT = { width: 1920, height: 1080 };
const files = { '/docs/a.md': '# A page\n\nSome words.\n\nMore words after them.\n' };

/** Sets the Column setting's root attribute (null takes it away) and reads where `selector`'s box sits in its parent. */
const placed = (page, selector, value) =>
  page.evaluate(
    ([selector, value]) => {
      const root = document.documentElement;
      if (value === null) root.removeAttribute('data-marxy-column');
      else root.setAttribute('data-marxy-column', value);
      const box = document.querySelector(selector);
      const parent = box.parentElement;
      const ps = getComputedStyle(parent);
      const b = box.getBoundingClientRect();
      const p = parent.getBoundingClientRect();
      const start = p.left + parent.clientLeft + parseFloat(ps.paddingLeft);
      const room = parent.clientWidth - parseFloat(ps.paddingLeft) - parseFloat(ps.paddingRight);
      return { lead: b.left - start, free: Math.max(0, room - b.width), em: parseFloat(getComputedStyle(box).fontSize) };
    },
    [selector, value],
  );

const want = (value, { free, em }) => {
  const clamp = (lo, v, hi) => Math.min(Math.max(v, lo), hi);
  if (value === 'offset') return Math.min(free / 2, clamp(2.5 * em, free * 0.2, 8 * em));
  if (value === 'left') return Math.min(free / 2, 2.5 * em);
  return free / 2;
};

/** Checks the box under each value, and that the three rules are told apart at this width. */
async function eachValue(page, selector, what) {
  const leads = {};
  for (const value of [null, 'offset', 'left', 'centred']) {
    const at = await placed(page, selector, value);
    const expected = want(value, at);
    assert.ok(Math.abs(at.lead - expected) <= 1, `${what} with Column ${value ?? 'unset'}: lead ${at.lead.toFixed(1)} px, wanted ${expected.toFixed(1)} px (free ${at.free.toFixed(1)}, em ${at.em})`);
    leads[value ?? 'unset'] = at.lead;
  }
  assert.ok(leads.left + 5 < leads.offset && leads.offset + 5 < leads.centred, `${what}: Left < Offset < Centred at 1920 px (${JSON.stringify(leads)})`);
  assert.ok(Math.abs(leads.unset - leads.centred) <= 1, `${what}: with no setting the box is centred, as before`);
}

test('a page of the app’s own places its column by the Column setting, centred with none', async () => {
  await withFrame({ files, open: ['/docs/a.md'], viewport: VIEWPORT }, async (p) => {
    await p.evaluate(() => window.__marxyHandle.open('marxy:tray'));
    await p.waitForSelector('[data-marxy-app-page="tray"] .marxy-apppage-column.marxy-placed');
    await eachValue(p, '[data-marxy-app-page="tray"] .marxy-apppage-column', 'the tray');
  });
});

test('the changes page’s bar places itself by the Column setting, centred with none', async () => {
  // A short measure leaves the bar room enough in its half of the window for the three rules to differ.
  await withFrame({ files, open: ['/docs/a.md'], viewport: VIEWPORT, config: 'measure = 45\n' }, async (p) => {
    await p.evaluate(async () => {
      const handle = window.__marxyHandle;
      const store = handle.document();
      await store.apply({ range: { start: 0, end: 0 }, replacement: 'x' });
      await (await import('/src/changes/page.ts')).openChangesPage(handle, store);
    });
    await p.waitForSelector('.marxy-changes-bar.marxy-placed:not([hidden])');
    await eachValue(p, '.marxy-changes-bar', 'the changes bar');
  });
});
