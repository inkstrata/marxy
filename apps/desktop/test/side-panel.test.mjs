// A kit's panel in the Side (kits/context-side.ts): drawn in the Side's column in front of a document beside, which comes back
// when the panel leaves, with its edge kept, Esc giving the Side back, and the glance and the narrow window going through the
// Side's one owner. Playwright WebKit over the memory shell; the panel is a probe defined here, as no kit brings one yet.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { pathsShown, rowOf, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const HOME = '/Users/ada/Documents/a.txt';
const BESIDE = '/Users/ada/Documents/b.md';
const files = { [HOME]: 'plain home\n', [BESIDE]: '# Beside\n\nstays put.\n' };

/** Makes the kit context over the running app and a probe panel that counts how often it is drawn and let go of. */
async function probe(p) {
  await p.evaluate(async () => {
    const { kitContextOf } = await import('/src/kits/context.ts');
    window.__kit = kitContextOf(window.__marxyHandle);
    window.__left = 0;
    window.__drawn = 0;
    window.__panel = (title = 'Probe') => ({
      title,
      mount(column) {
        window.__drawn += 1;
        const b = document.createElement('button');
        b.textContent = 'Probe button';
        column.append(b);
        return () => { window.__left += 1; };
      },
    });
  });
}
const show = (p, id = 'probe', title) => p.evaluate(([i, t]) => window.__kit.side.show(i, window.__panel(t)), [id, title]);
const layers = (p) => p.locator('[data-marxy-side-panel]').count();
const sideWidth = (p) => p.evaluate(() => window.__marxyHandle.panes().panes[1]?.host.getBoundingClientRect().width ?? 0);
const holder = (p) => p.evaluate(async () => (await import('/src/kits/side.ts')).sideOwnerOf(window.__marxyHandle).held());
const withPanel = (fn, o = {}) => withFrame({ files, open: [HOME], ...o }, async (p, env) => { await probe(p); await fn(p, env); });

test('with nothing beside, the panel makes the Side, with the focus in it, and Esc closes the Side again', async () => {
  await withPanel(async (p) => {
    assert.equal(await show(p), true);
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    assert.equal(await layers(p), 1);
    assert.equal(await p.evaluate(() => window.__drawn), 1);
    assert.equal(await holder(p), 'probe');
    const width = await sideWidth(p);
    assert.ok(width >= 299 && width <= 561, `the Side is 300 to 560 px wide: ${width}`);
    assert.ok(await p.evaluate(() => document.activeElement?.closest('[data-marxy-side-panel]') !== null), 'the focus is in the panel');
    assert.deepEqual(await rowOf(p), ['a.txt*', 'The Side'], 'the stand-in page has a tab while the panel is up');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
    assert.equal(await layers(p), 0);
    assert.equal(await p.evaluate(() => window.__left), 1, 'what the panel listened to is let go of once');
    assert.equal(await holder(p), null);
    assert.deepEqual(await rowOf(p), ['a.txt*'], 'the stand-in tab left the row');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().focused.slot), 0);
  });
});

test('in front of a document with unsaved edits nothing asks or saves, and the document comes back with its edits', async () => {
  await withPanel(async (p) => {
    await p.evaluate((f) => window.__marxyHandle.open(f, { target: 'other', focus: 'stay' }), BESIDE);
    await p.waitForFunction((f) => window.__marxyHandle.panes().panes[1]?.path() === f, BESIDE);
    await p.evaluate(async () => {
      const h = window.__marxyHandle;
      h.panes().focus(h.panes().panes[1]);
      const snap = h.document().snapshot();
      await h.dispatch({ type: 'apply', range: { file: snap.path, start: 0, end: 0 }, replacement: 'EDIT ', label: 'edit', baseVersion: snap.version });
      h.panes().focus(h.panes().panes[0]);
    });
    const writes = () => p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => /^write/.test(c.method)).length);
    const before = await writes();
    const tabs = await rowOf(p);
    assert.equal(await show(p), true);
    assert.equal(await layers(p), 1);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes.length), 2);
    assert.match(await p.textContent('.marxy-sidepanel-under'), /In front of b\.md, which comes back when Probe leaves the Side/);
    assert.equal(await p.evaluate(() => document.body.innerText.includes('unsaved changes')), false, 'nothing asks about the edits');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].content.hasUnsavedChanges()), true);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].article.hasAttribute('inert')), true, 'what is behind cannot be reached from the keyboard');
    assert.deepEqual((await rowOf(p)).map((t) => t.replace('*', '')), tabs.map((t) => t.replace('*', '')), 'the tab row is as it was');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('[data-marxy-side-panel]'));
    assert.deepEqual(await pathsShown(p), [HOME, BESIDE]);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].article.hasAttribute('inert')), false);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].content.hasUnsavedChanges()), true, 'the edits are still unsaved');
    assert.match(await p.evaluate(() => window.__marxyHandle.panes().panes[1].article.textContent), /EDIT/);
    assert.equal(await writes(), before, 'nothing was saved');
  });
});

test('the Side’s edge, dragged while the panel is up, is where the next panel starts, and the panes’ own split comes back', async () => {
  await withPanel(async (p) => {
    await show(p);
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    await p.evaluate(() => {
      const panes = window.__marxyHandle.panes();
      const main = panes.panes[0].host.parentElement;
      panes.setRatio(1 - 480 / main.getBoundingClientRect().width);
    });
    const dragged = await sideWidth(p);
    assert.ok(Math.abs(dragged - 480) < 3, `dragged to 480 px: ${dragged}`);
    await p.evaluate(() => window.__kit.side.close());
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
    await show(p);
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    const again = await sideWidth(p);
    assert.ok(Math.abs(again - dragged) < 3, `kept: ${dragged} then ${again}`);
    await p.evaluate(() => window.__kit.side.close());
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().ratio), 0.5, 'the split’s own ratio is as it was');
  });
});

test('another kit asking while a panel is up changes the panel and keeps the Side', async () => {
  await withPanel(async (p) => {
    await show(p, 'one', 'First');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    await show(p, 'two', 'Second');
    assert.equal(await layers(p), 1);
    assert.equal(await p.textContent('.marxy-sidepanel-title'), 'Second');
    assert.equal(await p.evaluate(() => window.__kit.side.id()), 'two', 'the panel now up is named');
    assert.equal(await holder(p), 'two');
    assert.equal(await p.evaluate(() => window.__left), 1, 'the first panel was let go of');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes.length), 2);
    await p.evaluate(() => window.__kit.side.close());
    assert.equal(await p.evaluate(() => window.__left), 2);
  });
});

test('the glance and a panel take the Side from each other through the one owner', async () => {
  await withPanel(async (p) => {
    await show(p);
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    await p.evaluate((f) => window.__kit.glance.show(f, { line: 'x', onlineOnly: false, size: 1 }), HOME);
    await p.waitForFunction((f) => window.__kit.glance.isOpen() && window.__marxyHandle.panes().panes[1]?.path() === f, HOME);
    assert.equal(await layers(p), 0, 'the panel gave the Side back before the glance took it');
    assert.equal(await p.evaluate(() => window.__left), 1);
    assert.equal(await holder(p), 'glance');
    await show(p);
    await p.waitForFunction(() => document.querySelector('[data-marxy-side-panel]'));
    assert.equal(await p.evaluate(() => window.__kit.glance.isOpen()), false, 'the glance gave the Side back before the panel took it');
    assert.equal(await holder(p), 'probe');
    await p.evaluate(() => window.__kit.side.close());
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
  });
});

test('the window narrowing below two columns has the panel give the Side back before any pane is given up', async () => {
  await withPanel(async (p) => {
    await show(p);
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    await p.setViewportSize({ width: 560, height: 900 });
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1 && !document.querySelector('[data-marxy-side-panel]'));
    assert.equal(await p.evaluate(() => window.__left), 1);
    assert.equal(await holder(p), null);
    assert.deepEqual(await rowOf(p), ['a.txt*'], 'the stand-in page is not remembered as a document to bring back');
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes.length), 1, 'nothing comes back that was never a document');
  });
});

test('the drawer’s placement counts the Side: where one pane leaves it docked, two columns shut it', async () => {
  await withPanel(async (p) => {
    const drawer = () => p.evaluate(() => document.body.getAttribute('data-marxy-drawer'));
    await p.waitForFunction(() => document.body.getAttribute('data-marxy-drawer') === 'docked');
    await show(p);
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    await p.waitForFunction(() => document.body.getAttribute('data-marxy-drawer') !== 'docked');
    assert.notEqual(await drawer(), 'docked');
    await p.evaluate(() => window.__kit.side.close());
    await p.waitForFunction(() => document.body.getAttribute('data-marxy-drawer') === 'docked');
  }, { viewport: { width: 1300, height: 900 } });
});

test('a press in the panel leaves the document in front the focused one: undo and kit.doc() act on it, not on the one covered', async () => {
  await withPanel(async (p, { mod }) => {
    await p.evaluate((f) => window.__marxyHandle.open(f, { target: 'other', focus: 'stay' }), BESIDE);
    await p.waitForFunction((f) => window.__marxyHandle.panes().panes[1]?.path() === f, BESIDE);
    await p.evaluate(async () => {
      const h = window.__marxyHandle;
      h.panes().focus(h.panes().panes[1]);
      const snap = h.document().snapshot();
      await h.dispatch({ type: 'apply', range: { file: snap.path, start: 0, end: 0 }, replacement: 'EDIT ', label: 'edit', baseVersion: snap.version });
      h.panes().focus(h.panes().panes[0]);
    });
    await show(p);
    await p.click('.marxy-sidepanel-body button');
    await p.click('.marxy-sidepanel-head');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().focused.slot), 0, 'the pane in front stays the focused one');
    assert.equal(await p.evaluate(() => window.__kit.doc()?.path), HOME);
    await p.keyboard.press(`${mod}+z`);
    await p.keyboard.press(`${mod}+s`);
    await p.waitForTimeout(200);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].content.hasUnsavedChanges()), true, 'the covered document still has its edit');
    assert.match(await p.evaluate(() => window.__marxyHandle.panes().panes[1].article.textContent), /EDIT/);
    assert.equal(await p.evaluate((f) => window.__marxyHandle.shell.calls.filter((c) => /^write/.test(c.method) && c.args[0] === f).length, BESIDE), 0, 'the covered document was not saved');
  });
});

test('what the covered pane draws after the panel opened is out of the keyboard\'s reach too', async () => {
  await withPanel(async (p) => {
    await show(p);
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    await p.evaluate(() => {
      const d = document.createElement('div');
      d.id = 'late';
      window.__marxyHandle.panes().panes[1].host.append(d);
    });
    await p.waitForFunction(() => document.getElementById('late')?.hasAttribute('inert'));
    await p.evaluate(() => window.__kit.side.close());
    await p.waitForFunction(() => !document.getElementById('late')?.hasAttribute('inert'));
  });
});
