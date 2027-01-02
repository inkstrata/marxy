// Lockdown as the reader meets it: turned on in Settings and on at once, the mark in the frame for as long as it is on, off
// asked once and only from the next start, a config.toml that cannot be read, and the HTML a document was allowed. What each
// call refuses is `shell-promises.ts`'s and `lockdown_tests.rs`'s; that each place asks the record is shell-can.test.mjs's.
// Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeKit, skip } from './support/kit.mjs';
import { withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(closeKit);

const PAGE = '/r/plan.md';
const HTML = '/r/notes.md';
const files = {
  [PAGE]: '# The plan\n\nRead [the tables](https://example.org/tides) first.\n',
  [HTML]: '# Notes\n\n<details>\n<summary>More</summary>\n\nThe rest of it.\n\n</details>\n\nThe end.\n',
};
const MARK = '.marxy-lockdown';
const ROW = '[data-marxy-setting="lockdown"]';
const SWITCH = `${ROW} [data-marxy-control="lockdown"]`;

const config = (page) => page.evaluate(async () => new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/config')));
const configBecomes = async (page, text) => {
  await page.waitForFunction(async (t) => new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/config')) === t, text);
};
const why = (page) => page.evaluate(() => window.__marxyHandle.shell.lockdown.why);
const settings = async (page) => {
  await page.evaluate(() => window.__marxyHandle.frame().left.toggleExtra('settings'));
  await page.waitForSelector(SWITCH, { state: 'attached' });
};
/** The mark's parent and whether its whole box is in the window. */
const mark = (page) =>
  page.evaluate((m) => {
    const el = document.querySelector(m);
    const b = el.getBoundingClientRect();
    return { in: el.parentElement === document.body ? 'body' : el.parentElement.className, seen: b.width > 0 && b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight };
  }, MARK);
/** What the notices on screen offer to do. */
const noticeOffers = (page) => page.$$eval('.marxy-notice .marxy-notice-action', (bs) => bs.map((b) => b.textContent.trim()));

test('turned on in Settings it is on at once, config.toml keeps it, and the mark is in the frame, folded or not', () =>
  withFrame({ files, open: [PAGE], config: 'size = 20\n' }, async (page) => {
    assert.equal(await page.isVisible(MARK), false, 'no mark while it is off');
    await settings(page);
    assert.equal(await page.isChecked(SWITCH), false);
    await page.locator(SWITCH).check();
    await configBecomes(page, 'size = 20\nlockdown = true\n');
    assert.equal(await why(page), 'set');
    await page.waitForSelector(MARK, { state: 'visible' });
    assert.equal(await page.innerText(MARK), 'Lockdown');
    assert.deepEqual(await mark(page), { in: 'marxy-tabbar', seen: true });
    assert.equal(await page.isChecked(SWITCH), true);
    assert.deepEqual(await page.$$eval('[data-marxy-leave]', (els) => els.map((e) => e.dataset.marxyLeave)), ['clipboard']);
    await page.evaluate(() => window.__marxyHandle.frame().fold());
    assert.deepEqual(await mark(page), { in: 'body', seen: true });
    await page.evaluate(() => window.__marxyHandle.frame().unfold());
    assert.deepEqual(await mark(page), { in: 'marxy-tabbar', seen: true });
  }));

test('a link followed while it is on gives its address, and its notice offers nothing that lifts it', () =>
  withFrame({ files, open: [PAGE], config: 'lockdown = true\n', lockdown: 'set' }, async (page) => {
    assert.equal(await page.isVisible(MARK), true, 'the mark is there from the start');
    await page.click('.marxy-article a[href^="https:"]');
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent.includes('https://example.org/tides')));
    assert.deepEqual(await noticeOffers(page), ['Copy the address']);
    assert.deepEqual(await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'openExternal')), []);
  }));

test('turned off it asks once, writes the file, and stays on until Marxy closes', () =>
  withFrame({ files, open: [PAGE], config: 'lockdown = true\n', lockdown: 'set' }, async (page) => {
    await settings(page);
    assert.equal(await page.isChecked(SWITCH), true);
    await page.locator(SWITCH).click();
    await page.waitForSelector(`${ROW} [data-marxy-confirm]`);
    assert.match(await page.innerText(`${ROW} [data-marxy-confirm]`), /Until Marxy closes, Lockdown stays on/);
    assert.equal(await config(page), 'lockdown = true\n', 'nothing is written before the answer');
    await page.click('[data-marxy-clear="lockdown-cancel"]');
    await page.waitForFunction((r) => !document.querySelector(`${r} [data-marxy-confirm]`), ROW);
    assert.equal(await page.isChecked(SWITCH), true);
    assert.equal(await config(page), 'lockdown = true\n');

    // The dot beside a changed setting asks the same question.
    await page.click(`${ROW} .marxy-setting-dot`);
    await page.click('[data-marxy-clear="lockdown-confirm"]');
    await configBecomes(page, 'lockdown = false\n');
    await page.waitForFunction((r) => /Still on until Marxy closes/.test(document.querySelector(r).textContent), ROW);
    assert.equal(await page.isChecked(SWITCH), false);
    assert.equal(await why(page), 'set');
    assert.equal(await page.isVisible(MARK), true);
    assert.equal(await page.evaluate(() => window.__marxyHandle.shell.can.openLinks), false);
  }));

test('a config.toml that cannot be read has it on: the mark, the notice and Settings say so, and nothing turns it off', () =>
  withFrame({ files, open: [PAGE], config: 'size = \n[[', lockdown: 'unreadable' }, async (page) => {
    assert.equal(await page.isVisible(MARK), true);
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent.includes('but for Lockdown, which is on')));
    await settings(page);
    assert.deepEqual([await page.isChecked(SWITCH), await page.isDisabled(SWITCH)], [true, true]);
    assert.match(await page.innerText(ROW), /On, and on at each start until config\.toml can be read/);
  }));

test('a hand edit that asks for it turns it on while Settings is open; one that takes it out turns nothing off', () =>
  withFrame({ files, open: [PAGE], config: 'size = 20\n' }, async (page) => {
    await settings(page);
    const edit = (text) =>
      page.evaluate((t) => {
        const { shell } = window.__marxyHandle;
        shell.plant('/config', new TextEncoder().encode(t));
        shell.emit([{ kind: 'modified', path: '/config' }]);
      }, text);
    await edit('lockdown = true\n');
    await page.waitForSelector(MARK, { state: 'visible' });
    assert.equal(await why(page), 'set');
    await edit('size = 20\n');
    await page.waitForFunction((r) => /Still on until Marxy closes/.test(document.querySelector(r).textContent), ROW);
    assert.equal(await why(page), 'set');
  }));

test('the HTML a document was allowed is not shown and not offered while it is on, and the grant is kept', () =>
  withFrame({ files, open: [HTML] }, async (page) => {
    const offer = '.marxy-notice button:text-is("Show this document\'s HTML")';
    const shown = () => page.evaluate(() => document.querySelector('.marxy-article details') !== null);
    const revoke = () =>
      page.evaluate(async () => {
        const { buildAppContext } = await import('/src/selection/bind.ts');
        return window.__marxyHandle.commands().find((c) => c.id === 'trust.revoke-html').when(buildAppContext(window.__marxyHandle));
      });
    await page.click(offer);
    await page.waitForFunction(() => document.querySelector('.marxy-article details') !== null);
    assert.equal(await revoke(), true);
    const trust = () => page.evaluate(async () => new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/data/trust.json')));
    const before = await trust();
    await page.evaluate(() => window.__marxyHandle.shell.lockDown());
    await page.waitForFunction(() => document.querySelector('.marxy-article details') === null);
    assert.equal(await shown(), false);
    assert.equal(await page.locator(offer).count(), 0);
    assert.equal(await revoke(), false);
    assert.equal(await trust(), before);
  }));

test('an offer to show a document\u2019s HTML goes when Lockdown comes on', () =>
  withFrame({ files, open: [HTML] }, async (page) => {
    const offer = '.marxy-notice button:text-is("Show this document\'s HTML")';
    await page.waitForSelector(offer);
    await page.evaluate(() => window.__marxyHandle.shell.lockDown());
    await page.waitForFunction(() => ![...document.querySelectorAll('.marxy-notice button')].some((b) => /HTML/.test(b.textContent)));
    assert.match(await page.innerText('.marxy-notice[data-notice-kind="blocked"]'), /simplified/);
  }));
