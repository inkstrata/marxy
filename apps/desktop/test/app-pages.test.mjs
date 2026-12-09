// A page of the app's own is opened by an address (`marxy:hue-test`): it has a tab, Back brings the document it
// replaced, and it opens beside one, with nothing asked of the shell for it. Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { pathsShown, rowOf, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const files = { '/docs/a.md': '# A page\n\nSome words.\n' };
const HUE = 'marxy:hue-test';
const PRIMARY = '[data-marxy-viewer="app"] [data-marxy-app-page="hue-test"] [data-marxy-primary]';

test('the hue test opens in a tab, the shell is not asked for it, and Back returns to the document', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await p.evaluate(() => {
      const asked = [];
      window.__asked = asked;
      const shell = window.__marxyHandle.shell;
      for (const name of ['readFile', 'peekFile', 'detectFiles', 'stat', 'markOpened', 'noteRecent', 'watch']) {
        const own = shell[name]?.bind(shell);
        if (own) shell[name] = (...args) => (asked.push([name, JSON.stringify(args)]), own(...args));
      }
    });
    await p.evaluate((a) => window.__marxyHandle.open(a), HUE);
    await p.waitForSelector(PRIMARY);
    assert.deepEqual(await pathsShown(p), [HUE]);
    assert.ok((await rowOf(p)).includes('The hue test*'), `the tab row: ${await rowOf(p)}`);
    assert.deepEqual(await p.evaluate(() => window.__asked.filter(([, args]) => args.includes('marxy:'))), [], 'nothing was asked of the shell for the address');
    // Its trials run in the pane, as they did over the page area.
    await p.click(PRIMARY);
    await p.waitForSelector('[data-marxy-app-page="hue-test"] .marxy-hue-trial');
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/docs/a.md');
    assert.equal(await p.evaluate(() => document.querySelector('[data-marxy-app-page]') !== null), false, 'the page is gone from the pane');
    await p.waitForFunction(() => document.querySelector('.marxy-article h1')?.textContent === 'A page');
    await p.keyboard.press('Alt+ArrowRight');
    await p.waitForSelector(PRIMARY);
  });
});

test('the hue test opens beside the document, which stays', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await p.evaluate((a) => window.__marxyHandle.open(a, { target: 'other' }), HUE);
    await p.waitForSelector(PRIMARY);
    assert.deepEqual(await pathsShown(p), ['/docs/a.md', HUE]);
    assert.ok(await p.evaluate(() => document.querySelector('.marxy-article h1')?.textContent === 'A page'), 'the document is still drawn in its pane');
  });
});

test('an address no page has is a failed page that says so', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await p.evaluate(() => window.__marxyHandle.open('marxy:no-such-page'));
    await p.waitForSelector('[data-marxy-failed]');
    assert.match(await p.evaluate(() => document.querySelector('[data-marxy-failed]').textContent), /no page called no-such-page/);
  });
});
