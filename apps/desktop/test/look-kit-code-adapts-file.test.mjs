// The dials' Code, Adapts and File sections in WebKit. Code: the page is the preview, so on a file of code its own language
// is the one listed, with its colours measured; File shows the look's file and says which and how much; each section's
// controls change the page and the look in the store.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';
import { idle } from './support/kit.mjs';
import { dock, openLook, pageTok, store } from './support/look-kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const PLAN = ['# Plan', '', 'The first paragraph of the plan, long enough to wrap at least once in a column.', '', 'A second paragraph.', ''].join('\n');
const FILES = { '/r/plans/plan.md': PLAN, '/r/src/main.py': 'def highest(readings):\n    return max(readings)\n', '/look.toml': 'on = true\nlook = "paper"\nmode = "day"\nlean = false\n' };
const settle = (page) => idle(page);

/** Code's measured list: its language, its heading, the keyword sample's colour and every ratio. */
const list = (page) =>
  page.evaluate(() => {
    const box = document.querySelector('.marxy-lk-code-toks');
    const keyword = box.querySelector('.marxy-lk-code-sample');
    return {
      lang: box.getAttribute('data-marxy-lang') ?? '',
      head: box.previousElementSibling.textContent,
      keyword: getComputedStyle(keyword).color,
      ratios: [...box.querySelectorAll('.marxy-lk-code-ratio')].map((x) => Number.parseFloat(x.textContent)),
    };
  });

const setRange = (page, locator, value) =>
  locator.evaluate((input, v) => {
    input.value = String(v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

test('Code lists the language of the page, measured, and any other picked; the page is the file itself', async () => {
  await withFrame({ files: FILES, open: ['/r/src/main.py'] }, async (page, { errors }) => {
    await openLook(page, 'code');
    const p = await list(page);
    assert.equal(p.lang, 'python', 'the file on the page is Python, so Python is listed');
    assert.match(p.head, /in Python/);
    assert.match(await page.locator('[data-marxy-pane="0"] .marxy-article').innerText(), /def highest/, 'the page is the reader’s own file, not a sample');
    assert.equal(p.keyword, await page.evaluate(() => getComputedStyle(document.querySelector('[data-marxy-pane="0"] .marxy-tok-keyword')).color), 'the sample is the colour the page has');

    await dock(page).locator('.marxy-lk-code-langs button', { hasText: /^Rust$/ }).click();
    await idle(page);
    const r = await list(page);
    assert.equal(r.lang, 'rust', 'the list is in Rust');
    assert.match(r.head, /in Rust/, 'and says so');
    assert.notEqual(r.keyword, p.keyword, 'the keyword sample changed colour');
    assert.ok(r.ratios.length >= 8 && r.ratios.every((x) => x >= 4.5), `every measured token is at least 4.5 : 1: ${r.ratios}`);
    assert.ok(p.ratios.every((x) => x >= 4.5), `and in Python: ${p.ratios}`);

    await dock(page).getByRole('radio', { name: 'One set for all' }).click();
    await idle(page);
    const one = await list(page);
    assert.equal(one.lang, '', 'one set for all: the list is in the shared colours');
    assert.match(one.head, /^Each token, measured$/, 'and its heading says so');
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).lookState().tweaks.paper?.perLanguage === false);
    assert.deepEqual(errors, []);
  });
});

test('the colour dial at ink only puts every language on the shared ink, on the page and in the store', async () => {
  await withFrame({ files: FILES, open: ['/r/src/main.py'] }, async (page, { errors }) => {
    await openLook(page, 'code');
    const own = '--marxy-pl-python-keyword';
    const shared = '--marxy-tok-keyword';
    assert.notEqual(await pageTok(page, own), await pageTok(page, shared), 'at its own half, Python has a keyword of its own');
    await setRange(page, dock(page).locator('.marxy-lk-range').first(), 0);
    await page.waitForFunction(([a, b]) => { const s = document.querySelector('[data-marxy-pane="0"]').style; return s.getPropertyValue(a) === s.getPropertyValue(b); }, [own, shared]);
    assert.equal(await dock(page).locator('.marxy-lk-dial-v').first().textContent(), 'ink only');
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).lookState().tweaks.paper?.code === 0);
    await dock(page).locator('.marxy-lk-range').first().dblclick();
    await page.waitForFunction(async () => (await import('/src/look/store.ts')).lookState().tweaks.paper?.code === undefined);
    assert.deepEqual(errors, []);
  });
});

test('Adapts: a rule switched changes the store; a rule built lands in userRules with its sentence and can be removed; night is decided', async () => {
  await withFrame({ files: FILES, open: ['/r/plans/plan.md'] }, async (page, { errors }) => {
    await openLook(page, 'adapts');
    await settle(page);
    const wide = dock(page).getByRole('switch', { name: 'On a very wide pane, let the type grow a little' });
    assert.equal(await wide.getAttribute('aria-checked'), 'false');
    await wide.click();
    await settle(page);
    assert.equal((await store(page)).rules.wide, true, 'the wide rule is on in the store');

    await dock(page).getByRole('textbox', { name: 'Folder' }).fill('notes');
    await dock(page).getByRole('combobox', { name: 'Look', exact: true }).selectOption('slate');
    await dock(page).getByRole('button', { name: 'Add the rule' }).click();
    await settle(page);
    let s = await store(page);
    const mine = s.userRules.find((r) => r.label === 'Files in notes/ use Slate');
    assert.ok(mine, `the rule is in userRules: ${s.userRules.map((r) => r.label)}`);
    assert.deepEqual(mine.when, { path: 'notes/' });
    assert.deepEqual(mine.set, { look: 'slate' });
    assert.equal(mine.on, true);
    assert.equal(await dock(page).getByRole('switch', { name: 'Files in notes/ use Slate' }).count(), 1, 'and listed with its switch');

    await dock(page).getByRole('combobox', { name: 'When' }).selectOption('night');
    await dock(page).getByRole('combobox', { name: 'Use' }).selectOption('size');
    await dock(page).getByRole('spinbutton', { name: 'Size' }).fill('22');
    await dock(page).getByRole('button', { name: 'Add the rule' }).click();
    await settle(page);
    s = await store(page);
    const night = s.userRules.find((r) => r.label === 'At night, size 22');
    assert.ok(night, `the night rule: ${s.userRules.map((r) => r.label)}`);
    assert.deepEqual(night.when, { scheme: 'night' });
    assert.deepEqual(night.set, { size: 22 });

    await dock(page).getByRole('combobox', { name: 'When' }).selectOption('kind');
    await dock(page).getByRole('combobox', { name: 'Kind of text' }).selectOption('diff');
    await dock(page).getByRole('combobox', { name: 'Use' }).selectOption('measure');
    await dock(page).getByRole('spinbutton', { name: 'Measure' }).fill('72');
    await dock(page).getByRole('button', { name: 'Add the rule' }).click();
    await settle(page);
    s = await store(page);
    const patches = s.userRules.find((r) => r.label === 'For patches, measure 72');
    assert.deepEqual(patches?.when, { kinds: ['diff'] });

    await dock(page).getByRole('button', { name: 'Remove the rule: Files in notes/ use Slate' }).click();
    await settle(page);
    s = await store(page);
    assert.equal(s.userRules.some((r) => r.label === 'Files in notes/ use Slate'), false, 'removed from userRules');
    assert.equal(await dock(page).getByRole('switch', { name: 'Files in notes/ use Slate' }).count(), 0, 'and from the list');

    await dock(page).getByRole('radio', { name: 'Clock' }).click();
    await settle(page);
    assert.equal((await store(page)).mode, 'clock');
    assert.match(await dock(page).locator('.marxy-lk-adapts-note').textContent(), /19:00/);
    assert.deepEqual(errors, []);
  });
});

test('File shows the look as its file, says which and how much, and follows a change', async () => {
  await withFrame({ files: FILES, open: ['/r/plans/plan.md'] }, async (page, { errors }) => {
    await openLook(page, 'file');
    await settle(page);
    const text = () => dock(page).locator('.marxy-lk-file-text').textContent();
    const a = await text();
    assert.match(a, /code_colour = 0\.5\s+# how much/);
    assert.match(a, /per_language = true\s+# which: Rust, Python, Go, TypeScript, JavaScript, SQL, Shell, CSS/);
    assert.match(await dock(page).locator('.marxy-lk-file-where').textContent(), /look\.toml/);
    await page.evaluate(async () => {
      const { lookState, setLookState } = await import('/src/look/store.ts');
      const s = lookState();
      setLookState({ ...s, tweaks: { ...s.tweaks, paper: { ...(s.tweaks.paper ?? {}), code: 0.8 } } });
    });
    await settle(page);
    const b = await text();
    assert.match(b, /code_colour = 0\.8/, 'the file follows the change');
    assert.notEqual(a, b);
    await dock(page).getByRole('button', { name: 'Copy' }).click();
    await page.waitForFunction(() => /Copied Paper as a file/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    assert.deepEqual(errors, []);
  });
});
