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

test('the tray is a tab with Back; a piece’s source opens its file beside, the tray kept', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await p.evaluate(async () => (await import('/src/tray/tray.ts')).collect({ path: '/docs/a.md', first: 3, last: 3, text: 'Some words.', note: '' }));
    await p.evaluate(() => window.__marxyHandle.open('marxy:tray'));
    await p.waitForSelector('[data-marxy-app-page="tray"] .marxy-piece');
    assert.ok((await rowOf(p)).includes('Tray*'), `the tab row: ${await rowOf(p)}`);
    await p.click('[data-marxy-app-page="tray"] .marxy-piece-src');
    await p.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/docs/a.md');
    assert.deepEqual(await pathsShown(p), ['marxy:tray', '/docs/a.md']);
    // The tray stays as it was, and draws what is collected while it is not in front.
    await p.evaluate(async () => (await import('/src/tray/tray.ts')).clearTray());
    assert.equal(await p.evaluate(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece').length), 0);
  });
});

test('a file’s reply is a tab that follows its notes, and lets go of them when its tab closes', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await p.evaluate(async () => (await import('/src/notes/store.ts')).setNotes('/docs/a.md', [{ l0: 2, l1: 3, key: 'Some words.', text: 'Check this' }]));
    await p.evaluate(() => window.__marxyHandle.open('marxy:reply:/docs/a.md'));
    await p.waitForSelector('[data-marxy-app-page="reply"] .marxy-piece');
    assert.ok((await rowOf(p)).includes('Reply to a.md*'), `the tab row: ${await rowOf(p)}`);
    assert.match(await p.textContent('[data-marxy-app-page="reply"] .marxy-piece'), /Check this/);
    await p.evaluate(async () => (await import('/src/notes/store.ts')).setNotes('/docs/a.md', []));
    await p.waitForFunction(() => document.querySelectorAll('[data-marxy-app-page="reply"] .marxy-piece').length === 0);
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/docs/a.md');
  });
});

test('layout.json and the history never name a page of the app, so a restart finds nothing missing', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await p.evaluate((a) => window.__marxyHandle.open(a, { target: 'other' }), HUE);
    await p.waitForSelector(PRIMARY);
    await p.waitForTimeout(400);
    await p.evaluate(() => window.__marxyHandle.shell.quit(0));
    const writes = await p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'writeFileAtomic').map((c) => [c.args[0], new TextDecoder().decode(c.args[1])]));
    const layout = writes.filter(([path]) => /layout\.json$/.test(path));
    assert.ok(layout.length > 0, 'the layout was written');
    for (const [path, text] of writes) assert.ok(!text.includes('marxy:'), `${path} names a page of the app: ${text}`);
    assert.deepEqual(JSON.parse(layout.at(-1)[1]).columns.map((c) => c.path), ['/docs/a.md']);
    const noted = await p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'noteRecent').map((c) => c.args[0]));
    assert.ok(noted.every((a) => !String(a).includes('marxy:')), `Recent heard of a page: ${noted}`);
  });
});

test('Run the hue test while it is open brings its tab forward and leaves its trials as they are', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    const run = () => p.evaluate(() => window.__marxyHandle.commands().find((c) => c.id === 'view.hue-test').run({}));
    await run();
    await p.waitForSelector(PRIMARY);
    await p.click(PRIMARY);
    await p.waitForSelector('[data-marxy-app-page="hue-test"] .marxy-hue-trial');
    await p.evaluate((a) => window.__marxyHandle.open(a, { target: 'other' }), '/docs/a.md');
    await p.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/docs/a.md');
    await run();
    await p.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a, HUE);
    assert.equal(await p.evaluate(() => document.querySelectorAll('[data-marxy-app-page]').length), 1, 'one hue test page');
    assert.equal(await p.evaluate(() => document.querySelector('[data-marxy-app-page] .marxy-hue-trial') !== null), true, 'its trial is still on screen');
  });
});

test('Alt+Left on a part tab of a page moves the tab and does not go Back', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await p.evaluate((a) => window.__marxyHandle.open(a), HUE);
    await p.waitForSelector(PRIMARY);
    await p.evaluate(() => {
      const nav = document.createElement('nav');
      nav.className = 'marxy-pbar';
      const b = document.createElement('button');
      b.id = 'probe-tab';
      b.textContent = 'Sheet';
      nav.append(b);
      document.querySelector('[data-marxy-app-page]').prepend(nav);
      b.focus();
    });
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForTimeout(300);
    assert.deepEqual(await pathsShown(p), [HUE]);
  });
});

test('Back and Forward step a pane showing an image', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64').toString('latin1');
  await withFrame({ files: { ...files, '/docs/dot.png': png }, open: ['/docs/a.md'] }, async (p) => {
    await p.evaluate(() => window.__marxyHandle.open('/docs/dot.png'));
    await p.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/docs/dot.png' && document.querySelector('[data-marxy-viewer]') !== null);
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/docs/a.md');
    await p.keyboard.press('Alt+ArrowRight');
    await p.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/docs/dot.png');
  });
});
