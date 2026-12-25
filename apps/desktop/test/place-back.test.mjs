// Back to a file that another program changed while it was away: the reader comes back to the text they left, not to the
// byte it stood at. Text put in above, below and at the reading line, the block edited and taken out; by Back, Forward, its
// tab once its document was let go, a relaunch, and a split that comes back.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { frames, quiet, skip, typesetIdle, until, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 240_000 }, fn);

const LONG = '/r/long.md';
const OTHER = '/r/other.md';
const sentence = (n) => `Sentence ${n} keeps a place on the page while the lines around it are set and the file changes under it.`;
const para = (n) => `P${n} ${sentence(n)} ${sentence(n + 1)} ${sentence(n + 2)}`;
const doc = `${Array.from({ length: 400 }, (_, n) => (n % 25 === 0 ? `## Part ${n}` : para(n))).join('\n\n')}\n`;
const more = `${'Text another program wrote. '.repeat(120)}\n\n`;
const files = { [LONG]: doc, [OTHER]: '# Other\n\nA short file.\n' };
const above = (text) => text.replace(para(10), more + para(10));

/** The first words at the reader's place in the pane at `slot`, and how far through the block they are. */
const here = (page, slot = 0) =>
  page.evaluate((slot) => {
    const { view } = window.__marxyHandle.panes().panes[slot];
    const at = view.position();
    const { bytes } = view.store().snapshot().buffer;
    return { words: new TextDecoder().decode(bytes.subarray(at.byteOffset, at.byteOffset + 60)).split('\n')[0], fraction: at.fraction, top: view.scroller.scrollTop };
  }, slot);
const settled = async (page) => {
  await quiet(page);
  await frames(page, 4);
};
const open = async (page, path) => {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await settled(page);
};
/** The long file, read as far as somewhere in P215's section, by the reader's own scroll; answers the place. */
async function readOn(page, slot = 0) {
  await page.evaluate((slot) => {
    const { scroller } = window.__marxyHandle.panes().panes[slot].view;
    scroller.scrollTop = 0.55 * (scroller.scrollHeight - scroller.clientHeight);
  }, slot);
  await settled(page);
  await page.evaluate((slot) => window.__marxyHandle.panes().panes[slot].view.scroller.scrollBy(0, 11), slot);
  await settled(page);
  const at = await here(page, slot);
  assert.match(at.words, /^P\d+ /, 'the reader is in a paragraph');
  return at;
}
const write = (page, text) => page.evaluate(({ path, text }) => window.__outside(path, text), { path: LONG, text });
const press = async (page, key, path) => {
  await page.keyboard.press(key);
  await until(page, (p) => window.__marxyHandle.currentPath() === p, path);
  await settled(page);
};
const numberOf = (at) => Number(/^P(\d+)/.exec(at.words)[1]);
const sameBlock = (back, left, how) => {
  assert.equal(back.words, left.words, how);
  assert.ok(Math.abs(back.fraction - left.fraction) < 0.15, `${how}: ${left.fraction.toFixed(2)} of the block, then ${back.fraction.toFixed(2)}`);
};

const boot = (fn, opts = {}) =>
  withApp({ files, open: [LONG], full: false, guard: true, viewport: { width: 1280, height: 900 }, ...opts }, async (page) => {
    await typesetIdle(page);
    await fn(page);
  });

test('Back comes to the same block, whatever changed on disk around it', async () => {
  await boot(async (page) => {
    for (const [how, change] of [
      ['nothing changed', (text) => text],
      ['more above', above],
      ['less above', (text) => text.replace(`${para(12)}\n\n${para(13)}\n\n${para(14)}\n\n`, '')],
      ['more below', (text) => text.replace(para(390), more + para(390))],
      ['more above and below', (text) => above(text).replace(para(390), more + para(390))],
      ['more just above it', (text, n) => text.replace(para(n), more + para(n))],
      ['more just below it', (text, n) => text.replace(para(n), `${para(n)}\n\n${more.trim()}`)],
    ]) {
      await write(page, doc);
      await open(page, LONG);
      const left = await readOn(page);
      await open(page, OTHER);
      await write(page, change(doc, numberOf(left)));
      await press(page, 'Alt+ArrowLeft', LONG);
      sameBlock(await here(page), left, how);
      await open(page, OTHER);
    }
  });
});

test('Back to a block that was edited is on what it says now; to one that is gone, on its heading', async () => {
  await boot(async (page) => {
    const left = await readOn(page);
    const n = numberOf(left);
    await open(page, OTHER);
    await write(page, above(doc).replace(para(n), `Now ${para(n)}`));
    await press(page, 'Alt+ArrowLeft', LONG);
    assert.ok((await here(page)).words.startsWith(`Now P${n} `), (await here(page)).words);
    await open(page, OTHER);
    await write(page, above(doc).replace(`${para(n)}\n\n`, ''));
    await press(page, 'Alt+ArrowLeft', LONG);
    assert.equal((await here(page)).words, `## Part ${Math.floor(n / 25) * 25}`);
    assert.equal(await page.evaluate(() => document.querySelectorAll('.marxy-notice').length), 0, 'nothing is said of it');
  });
});

test('Forward, and a tab whose document was let go, come to the same block', async () => {
  await boot(async (page) => {
    await open(page, LONG);
    const left = await readOn(page);
    await press(page, 'Alt+ArrowLeft', OTHER);
    await write(page, above(doc));
    await press(page, 'Alt+ArrowRight', LONG);
    sameBlock(await here(page), left, 'Forward');
    await open(page, OTHER);
    await page.evaluate(() => window.__marxyHandle.panes().stores.clearWarm());
    await write(page, above(above(doc)));
    await open(page, LONG);
    sameBlock(await here(page), left, 'its tab');
  }, { open: [OTHER] });
});

test('a place left in Source is the same text in Read', async () => {
  await boot(async (page) => {
    const left = await readOn(page);
    await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.toggleMode());
    await until(page, () => window.__marxyHandle.panes().panes[0].view.sourcePosition() !== null);
    await settled(page);
    assert.ok((await here(page)).words.length > 0);
    await open(page, OTHER);
    await write(page, above(doc));
    await press(page, 'Alt+ArrowLeft', LONG);
    assert.equal((await here(page)).words, left.words);
  });
});

test('the next launch comes to the same block, from a mark that holds none of the text', async () => {
  let left;
  let kept;
  await boot(async (page) => {
    left = await readOn(page);
    await open(page, OTHER);
    kept = await page.evaluate(() => window.__disk('/data/positions.json'));
  });
  await boot(
    async (page) => {
      await settled(page);
      sameBlock(await here(page), left, 'relaunch');
    },
    { files: { ...files, [LONG]: above(doc), '/data/positions.json': kept } },
  );
  assert.match(JSON.parse(kept).positions[LONG].mark, /^1(\.-?[0-9a-z]+)+$/);
  assert.doesNotMatch(kept, /Sentence|Part/);
});

test('a split that comes back shows the given-back file at the text it was left at', async () => {
  await boot(
    async (page) => {
      await readOn(page, 1);
      // The place kept is the one the pane has as it closes, in the narrow window: read here as it does.
      await page.evaluate(() => {
        const panes = window.__marxyHandle.panes();
        const close = panes.close;
        panes.close = (pane) => {
          const at = pane.view.position().byteOffset;
          window.__left = new TextDecoder().decode(pane.view.store().snapshot().buffer.bytes.subarray(at, at + 60)).split('\n')[0];
          return close(pane);
        };
      });
      const panes = (n) => until(page, (n) => window.__marxyHandle.panes().panes.length === n, n);
      await page.setViewportSize({ width: 800, height: 900 });
      await panes(1);
      const left = await page.evaluate(() => window.__left);
      assert.match(left, /^P\d+ /);
      await write(page, above(doc));
      await page.setViewportSize({ width: 1900, height: 900 });
      await panes(2);
      await until(page, (p) => window.__marxyHandle.panes().panes[1].path() === p, LONG);
      await settled(page);
      assert.equal((await here(page, 1)).words, left);
    },
    { open: [OTHER, LONG], viewport: { width: 1900, height: 900 } },
  );
});
