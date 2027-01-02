// An HTML page's own scripts, run after one press for that file: the offer above the page, the frame that keeps no origin,
// what a page that runs cannot reach, and Stop. In Chromium, the engine WebView2 is, and in WebKit. The address here is the
// memory shell's; the desktop shell's own, with its policy and the files beside the page, is run_page.rs's tests and the
// real window's (`check:tauri`).
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { after, test as nodeTest } from 'node:test';
import { chromium, webkit } from 'playwright';
import { closeHarness } from './support/two-pane.mjs';
import { withFrame } from './support/frame.mjs';

after(() => closeHarness());

const PAGE = '/r/plan.html';
const html = (title, script = '') => `<!doctype html><title>${title}</title><h1>${title}</h1><button id="b">0</button><script>
  document.querySelector('h1').textContent += ' drawn';
  b.onclick = () => { b.textContent = Number(b.textContent) + 1; };
  ${script}
</script>`;
const FILES = { '/r/README.md': '# Here\n', [PAGE]: html('Plan'), '/r/still.html': '<!doctype html><h1>Still</h1>' };
const RUN = { runPages: true };
const BAR = '.marxy-pagerun-bar';
const FRAME = 'iframe.marxy-pagerun';

const open = async (page, path) => {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await page.waitForSelector('[data-marxy-viewer="page"] iframe');
};
const press = (page, words) => page.click(`${BAR} button:text-is("${words}")`);
const running = (page) => page.frameLocator(FRAME);
const drawn = (page, words) => running(page).locator('h1', { hasText: words }).waitFor();
const trusted = (page) => page.evaluate(async () => JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/data/trust.json'))).documents);
const buttons = (page) => page.$$eval(`${BAR} button`, (bs) => bs.map((b) => b.textContent));

for (const engine of [chromium, webkit]) {
  const skip = !existsSync(engine.executablePath()) && process.env.MARXY_BROWSER_TESTS_REQUIRED !== '1' ? `Playwright ${engine.name()} is not installed here` : false;
  const test = (name, fn) => nodeTest(`${engine.name()}: ${name}`, { skip, timeout: 120_000 }, fn);
  const withPage = (options, fn) => withFrame({ files: FILES, open: ['/r/README.md'], can: RUN, launch: () => engine.launch(), ...options }, fn);

  test('nothing runs until it is asked; one press runs the page, it answers a click, and the next time it runs by itself', () =>
    withPage({}, async (page) => {
      await open(page, PAGE);
      await page.waitForSelector(`${BAR} button`);
      assert.match(await page.innerText(BAR), /^This page’s scripts are not run\. If you run it, it stays offline and sees only the files in its folder/);
      assert.equal(await page.locator(FRAME).count(), 0);
      assert.equal(await page.evaluate(() => document.querySelector('iframe.marxy-sandbox').contentDocument.querySelector('h1').textContent), 'Plan');

      await press(page, 'Run this page');
      await drawn(page, 'Plan drawn');
      await running(page).locator('#b').click();
      await running(page).locator('#b', { hasText: '1' }).waitFor();
      assert.equal(await page.getAttribute(FRAME, 'sandbox'), 'allow-scripts');
      assert.match(await page.innerText(BAR), /^This page runs its own scripts, offline\./);
      // The bar is Marxy's, outside the frame; the page has the room under it.
      const box = await page.locator(FRAME).boundingBox();
      assert.ok(box.height > 500 && box.width > 700, JSON.stringify(box));
      const kept = await trusted(page);
      assert.deepEqual(Object.keys(kept), [PAGE]);
      assert.equal(kept[PAGE].run, true);
      assert.equal(kept[PAGE].html, false, 'its HTML is not drawn in the reader’s own page for it');

      await open(page, '/r/still.html');
      assert.equal(await page.locator(BAR).count(), 0, 'a page with no scripts offers nothing');
      await open(page, PAGE);
      await drawn(page, 'Plan drawn');
    }));

  test('Stop takes the allowance back, and the page is the sandboxed one again', () =>
    withPage({ files: { ...FILES, '/data/trust.json': JSON.stringify({ version: 1, documents: { [PAGE]: { html: false, run: true, at: 1 } } }) } }, async (page) => {
      await open(page, PAGE);
      await drawn(page, 'Plan drawn');
      await press(page, 'Stop');
      await page.waitForSelector(`${BAR} button:text-is("Run this page")`);
      assert.equal(await page.locator(FRAME).count(), 0);
      assert.deepEqual(await trusted(page), {});
    }));

  test('a page that runs reaches no storage, no network and nothing of the window around it', () => {
    const probe = html('Probe', `
      const tried = {};
      const ask = (name, fn) => { try { tried[name] = 'reached: ' + String(fn()); } catch (e) { tried[name] = 'refused'; } };
      ask('above', () => parent.document.title);
      ask('top', () => { top.location.href = 'https://example.org/'; return 'sent'; });
      ask('storage', () => localStorage.length);
      ask('cookie', () => document.cookie);
      ask('popup', () => { if (window.open('https://example.org/') === null) throw 0; });
      tried.origin = self.origin;
      const img = new Promise((r) => { const i = new Image(); i.onload = () => r('reached'); i.onerror = () => r('refused'); i.src = 'https://example.org/a.png?' + document.title; });
      Promise.all([fetch('https://example.org/').then(() => 'reached', () => 'refused'), img]).then(([f, i]) => {
        document.querySelector('h1').textContent = JSON.stringify({ ...tried, fetch: f, img: i });
      });`);
    return withPage({ files: { ...FILES, [PAGE]: probe } }, async (page, { errors }) => {
      const off = [];
      // What the policy refuses never comes to a route; the browser still names it as a request.
      await page.context().route(/example\.org/, (route) => { off.push(route.request().url()); return route.abort(); });
      const at = page.url();
      await open(page, PAGE);
      await press(page, 'Run this page');
      await running(page).locator('h1', { hasText: '"fetch"' }).waitFor();
      const tried = JSON.parse(await running(page).locator('h1').textContent());
      assert.equal(tried.origin, 'null');
      for (const what of ['above', 'top', 'storage', 'popup', 'fetch', 'img']) assert.equal(tried[what], 'refused', `${engine.name()}, ${what}: ${JSON.stringify(tried)}`);
      assert.ok(['refused', 'reached: '].includes(tried.cookie), tried.cookie);
      assert.equal(page.url(), at);
      assert.deepEqual(off, []);
      // WebKit says the refusal of the window's address aloud, as an error of the page.
      for (let at = errors.length - 1; at >= 0; at--) if (/'allow-top-navigation' flag is not set/.test(errors[at])) errors.splice(at, 1);
    });
  });

  test('a page written again on disk runs as it is now; one saved with the same text is left running', () =>
    withPage({}, async (page) => {
      await open(page, PAGE);
      await press(page, 'Run this page');
      await running(page).locator('#b').click();
      const calls = () => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'runPage').length);
      assert.equal(await calls(), 1);
      const written = (t) => page.evaluate(([p, t]) => {
        const { shell } = window.__marxyHandle;
        shell.plant(p, new TextEncoder().encode(t));
        shell.emit([{ path: p, kind: 'modified' }]);
      }, [PAGE, t]);
      await written(FILES[PAGE]);
      // Past the stillness a change waits for.
      await page.waitForTimeout(900);
      assert.equal(await calls(), 1);
      assert.equal(await running(page).locator('#b').textContent(), '1', 'the page is where the reader left it');
      await written(html('Second'));
      await drawn(page, 'Second drawn');
      assert.equal(await calls(), 2);
    }));

  test('a link that leads off the page starts it again; a page that leaves by itself is stopped, and can be forgotten', () => {
    const leaves = html('Leaves', "addEventListener('load', () => setTimeout(() => { location.href = 'https://example.org/?' + document.title; }, 50));");
    const linked = html('Linked').replace('<button', '<a href="https://example.org/">off</a> <a href="#b">here</a> <button');
    return withPage({ files: { ...FILES, [PAGE]: linked, '/r/leaves.html': leaves } }, async (page) => {
      // Here no window policy stands over the frame, as the app's does: the address is refused instead.
      await page.context().route(/example\.org/, (route) => route.abort());
      await open(page, PAGE);
      await press(page, 'Run this page');
      await running(page).locator('#b').click();
      await page.waitForTimeout(1700);
      await running(page).locator('a', { hasText: 'here' }).click();
      await page.waitForTimeout(300);
      assert.equal(await running(page).locator('#b').textContent(), '1', 'a link within the page is the page’s own');
      await running(page).locator('a', { hasText: 'off' }).click();
      if (engine === webkit) {
        // WebKit stays where it is, and the page with it.
        await page.waitForTimeout(500);
        assert.equal(await running(page).locator('#b').textContent(), '1');
        return;
      }
      await running(page).locator('#b', { hasText: '0' }).waitFor();
      await drawn(page, 'Linked drawn');

      await open(page, '/r/leaves.html');
      await press(page, 'Run this page');
      await page.waitForFunction((b) => /It went to another address by itself/.test(document.querySelector(b)?.textContent ?? ''), BAR);
      assert.equal(await page.locator(FRAME).count(), 0);
      assert.deepEqual(await buttons(page), ['Do not run it', 'Run this page']);
      await press(page, 'Do not run it');
      await page.waitForFunction((b) => document.querySelectorAll(`${b} button`).length === 1, BAR);
      assert.deepEqual(Object.keys(await trusted(page)), [PAGE]);
    });
  });

  test('where the engine leaves a way out nothing is offered, and nothing already allowed runs', () =>
    withPage({ sealsPages: false, files: { ...FILES, '/data/trust.json': JSON.stringify({ version: 1, documents: { [PAGE]: { html: false, run: true, at: 1 } } }) } }, async (page) => {
      await open(page, PAGE);
      await page.waitForFunction((b) => /a way to the network that Marxy cannot close/.test(document.querySelector(b)?.textContent ?? ''), BAR);
      assert.deepEqual(await buttons(page), []);
      assert.equal(await page.locator(FRAME).count(), 0);
    }));

  test('Lockdown stops a page that runs, and offers nothing', () =>
    withPage({}, async (page) => {
      await open(page, PAGE);
      await press(page, 'Run this page');
      await drawn(page, 'Plan drawn');
      await page.evaluate(() => window.__marxyHandle.shell.lockDown());
      await page.waitForFunction((b) => /scripts are not run\. Lockdown is on\./.test(document.querySelector(b)?.textContent ?? ''), BAR);
      assert.deepEqual(await buttons(page), []);
      assert.equal(await page.locator(FRAME).count(), 0);
    }));

  test('a page that was starting when Marxy last ended is not run again until it is asked for', () =>
    withPage({ files: { ...FILES, '/data/trust.json': JSON.stringify({ version: 1, documents: { [PAGE]: { html: false, run: true, at: 1 } } }) } }, async (page) => {
      await page.evaluate((p) => localStorage.setItem('marxy-run-starting', p), PAGE);
      await open(page, PAGE);
      await page.waitForSelector(`${BAR} button`);
      assert.match(await page.innerText(BAR), /It was starting when Marxy last stopped, so it was not run again\./);
      assert.equal(await page.locator(FRAME).count(), 0);
      await press(page, 'Run this page');
      await drawn(page, 'Plan drawn');
      await page.waitForFunction(() => localStorage.getItem('marxy-run-starting') === null);
    }));
  test('the console in the Side holds what the page logged, threw, asked for and was refused, and what it says of each', () => {
    const noisy = html('Noisy', `
      console.log('hello', { a: 1 });
      console.warn('careful');
      alert('Saved?');
      if (confirm('Really?')) document.title = 'yes';
      setTimeout(() => { throw new Error('it broke'); }, 0);
      fetch('https://example.org/x').catch(() => {});
      window.open('https://example.org/w');`);
    return withPage({ files: { ...FILES, [PAGE]: noisy } }, async (page, { errors }) => {
      await page.context().route(/example\.org/, (route) => route.abort());
      await open(page, PAGE);
      await press(page, 'Run this page');
      await drawn(page, 'Noisy drawn');
      await page.waitForFunction((b) => /^Console \(1 error\)$/.test(document.querySelector(`${b} button`)?.textContent ?? ''), BAR);
      await press(page, 'Console (1 error)');
      await page.waitForSelector('.marxy-pageconsole-row');
      const rows = () => page.$$eval('.marxy-pageconsole-row', (r) => r.map((x) => x.textContent));
      await page.waitForFunction(() => document.querySelectorAll('.marxy-pageconsole-row').length >= 6);
      const said = (await rows()).join('\n');
      assert.match(said, /log hello \{"a":1\}/);
      assert.match(said, /warning careful/);
      assert.match(said, /dialog asked to show an alert: Saved\? · nothing was shown/);
      assert.match(said, /dialog asked you to confirm: Really\? · it was answered no/);
      assert.match(said, /error (Uncaught )?Error: it broke|error Script error/);
      assert.match(said, /refused opening a window at https:\/\/example\.org\/w · a page that runs opens no window/);
      assert.match(said, /refused loading https:\/\/example\.org\/x · a page that runs reaches no network/);
      // The page still ran: a dialog that got no answer did not stop it, and its title was not changed by a yes.
      assert.equal(await running(page).locator('h1').textContent(), 'Noisy drawn');
      // The harness counts an uncaught error as a failure; this one was thrown on purpose.
      for (let at = errors.length - 1; at >= 0; at--) if (/it broke|Script error/.test(errors[at])) errors.splice(at, 1);
      await page.click('.marxy-pageconsole button:text-is("Clear")');
      await page.waitForFunction(() => document.querySelectorAll('.marxy-pageconsole-row').length === 0);
    });
  });
}
