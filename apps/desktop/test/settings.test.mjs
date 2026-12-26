// The Settings page, as the reader sees it: the full app on the shipped skeleton and CSS over the memory shell, in
// WebKit. It is opened the way a reader opens it (`Mod+,`), searched, changed and reset through its own controls; the file it edits is
// the memory shell's `/config`. The schema's rules are packages/theme/src/settings-schema.test.ts, the privacy table's are
// src/settings/privacy.test.ts, and the byte rules of a line write are config.test.ts and src/settings/page.test.ts.
// Settings is a branch of the drawer (src/settings/settings.ts): one scroll of groups, a category each, under a
// search field, beside the page rather than over it, and its notices are the app's own. `category` reads one group.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { b64, harnessBase, shippedSkeleton } from './support/two-pane.mjs';
import { idle, openBrowser, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const para = (word) => `${word} runs long enough to wrap across several lines of the column, so the page is tall enough to scroll. `;
const files = {
  '/r/A.md': `# Alpha\n\n${para('Alpha').repeat(14)}\n\n## Later\n\n${para('Later').repeat(14)}\n`,
  '/r/code.ts': 'export const a = 1;\n\tconst b = 2;  \n',
};
/** A commented config.toml of a reader who has used the file by hand: the page must keep every byte of it that it does not change. */
const CONFIG = '# Marxy configuration. Edit freely; Marxy re-reads this file when it changes.\n\n# the size I like\nsize = 22   # my eyes\n\nexternal_editor = "code --goto {file}:{line}"\ncolour = "teal"\n\n[linux]\nweight_offset = 75\n';

/** config.toml as Windows' shell names it, and as the watch there and the disk do: `/` between names, and the disk's own case. */
const WINDOWS = 'C:\\Users\\ada\\AppData\\Roaming\\marxy\\config.toml';
const ON_DISK = 'C:/Users/Ada/AppData/Roaming/marxy/config.toml';

async function withPage(fn, { config = CONFIG, data = {}, width = 1280, height = 900, open = '/r/A.md', at = '/config' } = {}) {
  inGroup = null;
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    const base = await harnessBase();
    const { style, body } = shippedSkeleton();
    await page.route(`${base}app.html`, async (route) => {
      const response = await route.fetch();
      const html = (await response.text())
        .replace('</head>', `<style>${style}</style></head>`)
        .replace(/<body[^>]*>/, '<body data-marxy-mode="rendered" data-marxy-variant="dark">')
        .replace('<article id="doc" class="marxy-article"></article>', body);
      await route.fulfill({ response, body: html });
    });
    await page.goto(`${base}app.html`);
    await page.waitForFunction(() => typeof window.marxyApp?.start === 'function');
    const all = { ...files, ...data, ...(config === null ? {} : { [at === WINDOWS ? ON_DISK : at]: config }) };
    const encoded = Object.fromEntries(Object.entries(all).map(([path, text]) => [path, b64(text)]));
    await page.evaluate(
      async ({ encoded, open, at, disk }) => {
        const bytes = {};
        for (const [path, text] of Object.entries(encoded)) bytes[path] = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
        const { createMemoryShell } = await import('/src/shell/memory.ts');
        const { bootApplication } = await import('/src/main.ts');
        const shell = createMemoryShell(bytes);
        if (at !== disk) {
          shell.configPaths = async () => ({ config: at, data: '/data' });
          // Windows reaches one file by either spelling; the memory shell reads a file by the name it was given.
          for (const call of ['readFile', 'peekFile', 'writeFileAtomic']) {
            const run = shell[call].bind(shell);
            shell[call] = (path, ...rest) => run(path === at ? disk : path, ...rest);
          }
        }
        const handle = await bootApplication(shell, { argv: [open] });
        await handle.ready;
        window.__marxyHandle = handle;
        window.__config = async () => new TextDecoder().decode(await handle.shell.readFile(at));
        window.__cmd = async (id) => {
          const { commands } = await import('/src/commands/index.ts');
          return commands().find((c) => c.id === id).run({ showNotice() {} });
        };
      },
      { encoded, open, at, disk: at === WINDOWS ? ON_DISK : at },
    );
    await fn(page);
  } finally {
    await browser.close();
  }
}

const settle = (page) => idle(page);
const config = (page) => page.evaluate(() => window.__config());
/** Waits, on frames, until config.toml's text is `text`: the app writes it after the press, the test's timeout bounds the wait. */
const configBecomes = (page, text) => page.evaluate(async (t) => { while ((await window.__config()) !== t) await new Promise((r) => requestAnimationFrame(r)); }, text);
const isOpen = (page) => page.evaluate(() => document.querySelector('[data-marxy-settings]') !== null);
const TITLES = { general: 'General', appearance: 'Appearance', reading: 'Reading', source: 'Source', types: 'Content types', accessibility: 'Accessibility', privacy: 'Privacy', proposals: 'Proposals', advanced: 'Advanced' };
/** The group `rowKeys` reads: every group is drawn at once, so a category is a group to look in, not a page to go to. */
let inGroup = null;
const openByKey = async (page) => {
  await page.keyboard.press('ControlOrMeta+Comma');
  await page.waitForSelector('[data-marxy-settings]');
  await settle(page);
};
const rowKeys = (page) => page.evaluate((title) => {
  const groups = [...document.querySelectorAll('[data-marxy-settings] .marxy-settings-group')];
  const scope = title === null ? groups : groups.filter((g) => g.querySelector('.marxy-dlab span')?.textContent === title);
  return scope.flatMap((g) => [...g.querySelectorAll('[data-marxy-setting]')].map((r) => r.getAttribute('data-marxy-setting')));
}, inGroup);
const category = async (page, id) => {
  inGroup = TITLES[id];
  await page.locator('[data-marxy-settings] .marxy-settings-group', { has: page.locator('.marxy-dlab span', { hasText: TITLES[id] }) }).first().scrollIntoViewIfNeeded();
  await settle(page);
};
const FIELD = '[data-marxy-settings] input[type="search"]';
const search = async (page, text) => {
  inGroup = null;
  await page.fill(FIELD, text);
  await settle(page);
};
const row = (key) => `[data-marxy-setting="${key}"]`;
const pillTexts = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent));

test('Mod+, unfolds a folded window and shows Settings in the drawer', async () => {
  await withPage(async (page) => {
    await page.evaluate(() => window.__marxyHandle.frame().fold());
    await openByKey(page);
    assert.equal(await page.evaluate(() => (window.__marxyHandle.frame().folded ? 'folded' : 'unfolded')), 'unfolded', 'a folded window is unfolded for it');
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-drawer')?.dataset.marxyBranch ?? null), 'settings');
  });
});

test('Mod+, opens Settings in the drawer beside the page (a hosted branch, `[data-marxy-branch=settings]`); its groups are the card categories, and Collections, which has no key, is not drawn', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    await page.waitForSelector('.marxy-drawer[data-marxy-branch="settings"] [data-marxy-settings]');
    const state = await page.evaluate(() => {
      const main = document.getElementById('marxy-main');
      const settings = document.querySelector('[data-marxy-settings]');
      return {
        branch: document.querySelector('.marxy-drawer')?.dataset.marxyBranch ?? null,
        inDrawer: document.querySelector('.marxy-drawer')?.contains(settings) ?? false,
        hidden: main.hidden,
        inert: main.inert,
        groups: [...settings.querySelectorAll('.marxy-settings-group > .marxy-dlab span')].map((t) => t.textContent),
        region: settings.querySelector('.marxy-settings-pane')?.getAttribute('aria-label'),
      };
    });
    assert.equal(state.branch, 'settings');
    assert.equal(state.inDrawer, true, 'Settings is a branch of the drawer');
    assert.equal(state.hidden, false, 'the page stays beside it');
    assert.equal(state.inert, false);
    assert.deepEqual(state.groups, ['General', 'Appearance', 'Reading', 'Source', 'Content types', 'Accessibility', 'Privacy', 'Proposals', 'Advanced']);
    assert.equal(state.region, 'Settings');
    // Each category shows only keys that exist: the Reading ones are the five of config.toml.
    await category(page, 'reading');
    assert.deepEqual(await rowKeys(page), ['size', 'measure', 'column', 'typeset', 'verbs']);
    // The chord is the branch's own press: again goes back to the panel, and a third press draws it once.
    await page.keyboard.press('ControlOrMeta+Comma');
    await page.waitForFunction(() => document.querySelector('[data-marxy-settings]') === null && document.querySelector('.marxy-drawer')?.dataset.marxyLeft === 'places');
    await openByKey(page);
    assert.equal(await page.evaluate(() => document.querySelectorAll('[data-marxy-settings]').length), 1);
    // Folding hides it with the rest of the frame.
    await page.evaluate(() => window.__marxyHandle.frame().fold());
    await page.waitForFunction(() => document.querySelector('[data-marxy-settings]')?.checkVisibility() !== true);
    assert.equal(await page.evaluate(() => document.getElementById('marxy-main').hidden), false);
  });
});

test('typing "whitespace" shows Show whitespace; turning it on writes one line, Source shows whitespace at once, the dot appears, and clicking it restores the file\'s bytes exactly', async () => {
  await withPage(async (page) => {
    // Source is the pane's mode, so there is an editor to show it in.
    await page.evaluate(() => window.__marxyHandle.open('/r/code.ts'));
    await page.evaluate(() => window.__cmd('view.mode-source'));
    await page.waitForFunction(() => document.body.dataset.marxyMode === 'source');
    await page.waitForSelector('.cm-editor');
    const marks = () => page.evaluate(async () => {
      const { activeSourceEditor, hasWhitespaceMarks } = await import('/src/source/editor.ts');
      const editor = activeSourceEditor();
      return editor ? hasWhitespaceMarks(editor.view) : null;
    });
    assert.equal(await marks(), false);
    await openByKey(page);
    await search(page, 'whitespace');
    assert.deepEqual(await rowKeys(page), ['show_whitespace'], 'only the setting that matches');
    assert.equal(await page.locator(`${row('show_whitespace')} .marxy-setting-label`).textContent(), 'Show whitespace');
    assert.equal(await page.locator(`${row('show_whitespace')} [data-marxy-dot]`).count(), 0, 'unchanged: no dot');
    await page.locator(`${row('show_whitespace')} input[role="switch"]`).check();
    await settle(page);
    assert.equal(await config(page), CONFIG.replace('[linux]', 'show_whitespace = true\n[linux]'),
      'one line is added before the first table, and no other byte moves');
    assert.equal(await marks(), true, 'the Source pane shows whitespace at once');
    assert.equal(await page.locator(`${row('show_whitespace')} [data-marxy-dot]`).count(), 1, 'the dot appears');
    assert.equal(await page.locator(`${row('show_whitespace')} [data-marxy-dot]`).getAttribute('aria-label'), 'Reset Show whitespace to its default, Off');
    await page.click(`${row('show_whitespace')} [data-marxy-dot]`);
    await settle(page);
    assert.equal(await config(page), CONFIG, 'the file\'s bytes are exactly what they were');
    assert.equal(await marks(), false);
    assert.equal(await page.locator(`${row('show_whitespace')} [data-marxy-dot]`).count(), 0);
  });
});

test('search finds a setting by its words and by its key, across every category, and says how a key or word matched', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    await search(page, 'font');
    assert.ok((await rowKeys(page)).includes('size'), 'a hidden word of Text size');
    await search(page, 'copy_format');
    assert.deepEqual(await rowKeys(page), ['copy_format']);
    await search(page, 'contrast');
    assert.ok((await rowKeys(page)).includes('contrast'));
    await search(page, 'zzzz');
    assert.deepEqual(await rowKeys(page), []);
    assert.match(await page.locator('[data-marxy-settings] .marxy-settings-pane > .marxy-dnote').textContent(), /No setting matches/);
    // Esc clears the search, and leaves Settings up. A docked drawer is not closed by Esc (frame.ts closes
    // only a drawer over the page; frame-drawer holds that).
    await page.keyboard.press('Escape');
    assert.equal(await page.inputValue(FIELD), '');
    assert.equal(await isOpen(page), true);
  });
});

test('a changed value carries the dot already in the file: size = 22 is changed, the others are not; the nav counts them', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    assert.match(await page.locator('.marxy-settings-count').textContent(), /2 settings changed/);
    await category(page, 'reading');
    assert.equal(await page.locator(`${row('size')} [data-marxy-dot]`).count(), 1);
    assert.equal(await page.locator(`${row('measure')} [data-marxy-dot]`).count(), 0);
    assert.match(await page.locator(`${row('size')} .marxy-setting-meta`).textContent(), /Changed/);
    // Resetting it removes its line, comment and all, and nothing else; Undo puts it back.
    await page.click(`${row('size')} [data-marxy-dot]`);
    await configBecomes(page, CONFIG.replace('size = 22   # my eyes\n', ''));
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((n) => /Reset Text size/.test(n.textContent)));
    assert.equal(await config(page), CONFIG.replace('size = 22   # my eyes\n', ''));
    assert.ok((await pillTexts(page)).some((t) => /Reset Text size/.test(t)));
    // The notice is redrawn as the file reloads; press its button once it holds still, not while it is replaced.
    await idle(page);
    await page.locator('.marxy-notice .marxy-notice-action').click();
    await configBecomes(page, CONFIG);
    assert.equal(await config(page), CONFIG, 'Undo puts the line back exactly, its comment included');
  });
});

test('Typeset off disables Measure, and the control says why', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    await category(page, 'reading');
    assert.equal(await page.locator(`${row('measure')} input[type="range"]`).isDisabled(), false);
    await page.locator(`${row('typeset')} input[role="switch"]`).uncheck();
    await settle(page);
    assert.match(await config(page), /typeset = false/);
    assert.equal(await page.locator(`${row('measure')} input[type="range"]`).isDisabled(), true);
    const why = await page.locator(`${row('measure')} .marxy-setting-why`).textContent();
    assert.match(why, /Needs Typeset/);
    // The reason is tied to the control for assistive technology.
    const described = await page.locator(`${row('measure')} input[type="range"]`).getAttribute('aria-describedby');
    assert.ok(described.split(' ').some((id) => id.endsWith('-why')));
    await page.locator(`${row('typeset')} input[role="switch"]`).check();
    await settle(page);
    assert.equal(await page.locator(`${row('measure')} input[type="range"]`).isDisabled(), false);
    // The column guide's rule is a sentence, not a switch.
    await category(page, 'source');
    assert.match(await page.locator(`${row('column_guide')} .marxy-setting-note`).textContent(), /\.editorconfig/);
  });
});

test('Measure and Variant are applied at once, and written as one line each', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    await category(page, 'reading');
    await page.locator(`${row('measure')} input[type="range"]`).fill('58');
    await settle(page);
    assert.match(await config(page), /\nmeasure = 58\n/);
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--marxy-measure-chars')), '58');
    await category(page, 'appearance');
    await page.locator(`${row('variant')} input[value="light"]`).check();
    await settle(page);
    assert.match(await config(page), /\nvariant = "light"\n/);
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-marxy-variant') ?? document.body.getAttribute('data-marxy-variant')), 'light');
    // Ink is the default: the choice that writes a line is another theme.
    assert.equal(await page.locator(`${row('theme')} select`).inputValue(), '');
    await page.locator(`${row('theme')} select`).selectOption('night-paper');
    await settle(page);
    assert.match(await config(page), /\ntheme = "night-paper"\n/);
    assert.equal(await page.evaluate(async () => (await import('/src/theme/user-theme.ts')).currentThemeName()), 'night-paper');
  });
});

test('a hand edit to config.toml shows on the page at once, and an unknown key is kept and listed under Advanced', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    await category(page, 'source');
    assert.equal(await page.locator(`${row('show_whitespace')} input[role="switch"]`).isChecked(), false);
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      h.shell.plant('/config', new TextEncoder().encode('show_whitespace = true\n# by hand\n'));
      h.shell.emit([{ kind: 'modified', path: '/config' }]);
    });
    await page.waitForFunction(() => document.querySelector('[data-marxy-setting="show_whitespace"] input[role="switch"]')?.checked === true);
    assert.equal(await page.locator(`${row('show_whitespace')} [data-marxy-dot]`).count(), 1);
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      h.shell.plant('/config', new TextEncoder().encode('colour = "teal"\nshow_whitespace = true\n'));
      h.shell.emit([{ kind: 'modified', path: '/config' }]);
    });
    await page.waitForFunction(() => document.querySelector('.marxy-settings-advanced')?.textContent.includes('colour'));
    await category(page, 'advanced');
    assert.match(await page.locator('.marxy-settings-advanced').textContent(), /Kept as they are.*colour/);
    // A change made now writes over the file as it is, so the unknown key survives.
    await category(page, 'source');
    await page.locator(`${row('show_whitespace')} [data-marxy-dot]`).click();
    await settle(page);
    assert.equal(await config(page), 'colour = "teal"\n');
  });
});

/** The file is `text` now (null: it is gone), by another program, and the watch says `events`. */
const elsewhere = (page, text, events, at = '/config') => page.evaluate(({ text, events, at }) => {
  const { shell } = window.__marxyHandle;
  if (text === null) shell.remove(at);
  else shell.plant(at, new TextEncoder().encode(text));
  shell.emit(events);
}, { text, events, at });
const switchBecomes = (page, on) => page.waitForFunction((on) => document.querySelector('[data-marxy-setting="show_whitespace"] input[role="switch"]')?.checked === on, on);

test('with a config path in Windows\' spelling an edit made elsewhere redraws the open page: written in place, written beside and renamed over, not valid, and deleted and made again', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    assert.equal(await page.locator('.marxy-settings-count').textContent(), 'config.toml \u00b7 2 settings changed', 'the file by its name, not its whole path');
    await elsewhere(page, 'show_whitespace = true\n', [{ kind: 'modified', path: ON_DISK }], ON_DISK);
    await switchBecomes(page, true);
    await elsewhere(page, 'size = 22\n', [{ kind: 'modified', path: ON_DISK }], ON_DISK);
    await switchBecomes(page, false);
    // An editor's save: a file beside it, renamed over it. The rename names config.toml as where it went.
    await elsewhere(page, 'show_whitespace = true\n', [{ kind: 'renamed', path: `${ON_DISK}.tmp`, to: ON_DISK }], ON_DISK);
    await switchBecomes(page, true);
    await elsewhere(page, 'show_whitespace = \n', [{ kind: 'modified', path: ON_DISK }], ON_DISK);
    await page.waitForSelector('.marxy-settings-warning');
    assert.equal(await page.locator(`${row('show_whitespace')} input[role="switch"]`).isChecked(), true, 'the settings in force stand, and the page says why');
    await elsewhere(page, 'show_whitespace = true\n', [{ kind: 'modified', path: ON_DISK }], ON_DISK);
    await page.waitForFunction(() => document.querySelector('.marxy-settings-warning') === null);
    await switchBecomes(page, true);
    await elsewhere(page, null, [{ kind: 'removed', path: ON_DISK }], ON_DISK);
    await switchBecomes(page, false);
    await category(page, 'advanced');
    assert.equal(await page.locator('[data-marxy-advanced="open-source"]').isDisabled(), true, 'there is no file to open');
    await elsewhere(page, 'show_whitespace = true\n', [{ kind: 'created', path: ON_DISK }], ON_DISK);
    await switchBecomes(page, true);
    // And a change made here is over what the page now shows.
    await page.locator(`${row('show_whitespace')} [data-marxy-dot]`).click();
    await configBecomes(page, '');
  }, { at: WINDOWS });
});

test('an edit made elsewhere leaves a field being typed in as it is, redraws every other row, and names the field; Enter then writes it, a field let go unchanged shows the file, and a slider held is kept too', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    const field = page.locator(`${row('external_editor')} input[type="text"]`);
    const typed = () => field.evaluate((f) => ({ value: f.value, caret: f.selectionStart, focused: f === document.activeElement }));
    await field.focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' --wait');
    await page.keyboard.press('ArrowLeft');
    const before = await typed();
    assert.equal(before.value, 'code --goto {file}:{line} --wait');
    // The window is left for the editor: the field loses the focus, and nothing is given to the file.
    await field.evaluate((f) => f.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    await elsewhere(page, 'external_editor = "vim"\nshow_whitespace = true\n', [{ kind: 'modified', path: '/config' }]);
    await switchBecomes(page, true);
    assert.deepEqual(await typed(), { ...before, focused: true }, 'what was typed, and the caret, are where they were');
    assert.equal(await page.locator('[data-marxy-settings] [data-marxy-setting="external_editor"]').count(), 1);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.marxy-settings-group > .marxy-dlab span')].map((t) => t.textContent)), Object.values(TITLES), 'the groups stand in their order');
    assert.ok((await pillTexts(page)).some((t) => /changed on disk/.test(t) && /but for External editor, which you are changing/.test(t)), (await pillTexts(page)).join(' | '));
    await page.keyboard.press('Enter');
    await configBecomes(page, 'external_editor = \'code --goto {file}:{line} --wait\'\nshow_whitespace = true\n');
    // Typed and taken back: nothing is given to the file, and what the file says since is shown.
    await field.focus();
    await page.keyboard.press('End');
    await page.keyboard.type('x');
    await elsewhere(page, 'external_editor = "vim"\n', [{ kind: 'modified', path: '/config' }]);
    await switchBecomes(page, false);
    await page.keyboard.press('Backspace');
    await page.locator(FIELD).focus();
    await page.waitForFunction(() => document.querySelector('[data-marxy-setting="external_editor"] input')?.value === 'vim');
    assert.equal(await config(page), 'external_editor = "vim"\n');
    // A slider being dragged is in the hand too: the one the pointer holds stays in the page until it is let go.
    const slider = await page.locator(`${row('measure')} input[type="range"]`).elementHandle();
    await slider.evaluate((s) => { s.value = '58'; s.dispatchEvent(new Event('input', { bubbles: true })); });
    await elsewhere(page, 'show_whitespace = true\n', [{ kind: 'modified', path: '/config' }]);
    await switchBecomes(page, true);
    assert.deepEqual(await slider.evaluate((s) => [s.isConnected, s.value]), [true, '58']);
    await slider.evaluate((s) => s.dispatchEvent(new Event('change', { bubbles: true })));
    await configBecomes(page, 'show_whitespace = true\nmeasure = 58\n');
  });
});

test('while Marxy asks whether to clear the versions, an edit made elsewhere takes the focus from nothing: not from a field being typed in, nor from Cancel', async () => {
  const sha = 'a'.repeat(64);
  await withPage(async (page) => {
    await openByKey(page);
    await page.waitForSelector('[data-marxy-clear="ask"]:enabled');
    const focused = () => page.evaluate(() => document.activeElement.dataset.marxyClear ?? document.activeElement.closest('[data-marxy-setting]')?.dataset.marxySetting);
    await page.click('[data-marxy-clear="ask"]');
    assert.equal(await focused(), 'cancel');
    await elsewhere(page, 'external_editor = "vi"\nshow_whitespace = true\n', [{ kind: 'modified', path: '/config' }]);
    await switchBecomes(page, true);
    await settle(page);
    assert.equal(await focused(), 'cancel', 'the question stands, and Enter still says no');
    const field = page.locator(`${row('external_editor')} input[type="text"]`);
    await field.focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' -x');
    await elsewhere(page, 'external_editor = "vim"\n', [{ kind: 'modified', path: '/config' }]);
    await switchBecomes(page, false);
    await settle(page);
    assert.deepEqual([await focused(), await field.inputValue()], ['external_editor', 'vi -x']);
    assert.equal(await config(page), 'external_editor = "vim"\n', 'and what was half typed is not given to the file');
    assert.equal(await page.locator('[data-marxy-clear="confirm"]').count(), 1);
  }, { data: { [`/data/versions-${sha}.json`]: '{"version":1}', [`/data/versions-${sha}-01`]: 'hello' } });
});

test('the page\'s own write, heard before it has returned, is not taken for another program\'s; one save told in several events is said once', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    await page.evaluate(() => {
      const { shell } = window.__marxyHandle;
      const write = shell.writeFileAtomic.bind(shell);
      shell.writeFileAtomic = async (...args) => {
        const done = await write(...args);
        shell.emit([{ kind: 'modified', path: args[0] }]);
        // The write answers two frames after the watch has: long enough for the page to have read the file.
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return done;
      };
      window.__said = [];
      new MutationObserver((all) => {
        for (const m of all) for (const n of m.addedNodes) if (/changed on disk/.test(n.textContent ?? '')) window.__said.push(n.textContent);
      }).observe(document.getElementById('marxy-notices') ?? document.body, { childList: true, subtree: true });
    });
    await page.locator(`${row('show_whitespace')} input[role="switch"]`).click();
    await configBecomes(page, CONFIG.replace('[linux]', 'show_whitespace = true\n[linux]'));
    await page.waitForSelector(`${row('show_whitespace')} [data-marxy-dot]`);
    await settle(page);
    assert.deepEqual(await page.evaluate(() => window.__said), []);
    await page.evaluate(() => {
      const { shell } = window.__marxyHandle;
      shell.plant('/config', new TextEncoder().encode('size = 30\n'));
      for (const kind of ['removed', 'created', 'modified']) shell.emit([{ kind, path: '/config' }]);
    });
    await switchBecomes(page, false);
    await settle(page);
    assert.equal(await page.evaluate(() => window.__said.length), 1);
  });
});

test('a config.toml that changed on disk since the page showed it is never overwritten: the change is refused, the page shows the file and says so', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    await category(page, 'source');
    // Another program writes the file and the page has not heard (no event), then the reader changes a setting.
    const theirs = '# written by another program\nsize = 30\n';
    await page.evaluate((t) => window.__marxyHandle.shell.plant('/config', new TextEncoder().encode(t)), theirs);
    // One click: `check()` would click again when the control springs back to what the file says.
    await page.locator(`${row('show_whitespace')} input[role="switch"]`).click();
    await settle(page);
    assert.equal(await config(page), theirs, 'not a byte of their file was overwritten');
    assert.ok((await pillTexts(page)).some((t) => /changed on disk/.test(t) && /Show whitespace was not changed/.test(t)), (await pillTexts(page)).join(' | '));
    assert.equal(await page.locator(`${row('show_whitespace')} input[role="switch"]`).isChecked(), false, 'the control shows the file, not the refused change');
    // The page shows the file as it is now: size = 30 is the one change.
    await category(page, 'reading');
    assert.equal(await page.locator(`${row('size')} input[type="range"]`).inputValue(), '30');
  });
});

test('Privacy is computed: each file Marxy keeps with its path and size, what can leave this Mac, and the sentence; Clear all versions asks first and says it is permanent', async () => {
  const sha = 'c'.repeat(40);
  await withPage(async (page) => {
    await openByKey(page);
    await category(page, 'privacy');
    await page.waitForSelector('[data-marxy-stored]');
    const stored = await page.evaluate(() => [...document.querySelectorAll('[data-marxy-stored]')].map((li) => ({
      id: li.getAttribute('data-marxy-stored'),
      name: li.querySelector('.marxy-settings-stored-name').textContent,
      size: li.querySelector('.marxy-settings-stored-size').textContent,
      path: li.querySelector('.marxy-settings-stored-path').textContent,
    })));
    assert.deepEqual(stored.map((s) => s.id), ['config', 'collection', 'positions', 'history', 'trust', 'workspace', 'layout', 'kinds', 'readings', 'index', 'versions', 'drafts']);
    const by = Object.fromEntries(stored.map((s) => [s.id, s]));
    assert.match(by.config.size, /\d+ B$/);
    assert.match(by.positions.size, /^\d+(\.\d)? (B|KB)$/, 'a size as the folder reports it');
    assert.equal(by.kinds.size, 'not written yet', 'a file Marxy has not written says so');
    assert.match(by.versions.size, /^of \d+ files?, /, 'versions are counted by the files they are of');
    assert.ok(by.positions.path.endsWith('/positions.json') && by.positions.path.startsWith('/data'), by.positions.path);
    const leaves = await page.evaluate(() => [...document.querySelectorAll('[data-marxy-leave]')].map((li) => li.getAttribute('data-marxy-leave')));
    assert.deepEqual(leaves, ['open-link', 'remote-image', 'clipboard']);
    // A message's images are fetched through the shell on request now: the row is built and carries no status.
    assert.equal(await page.locator('[data-marxy-leave="remote-image"] .marxy-settings-leave-status').count(), 0);
    assert.equal(await page.locator('.marxy-settings-nothing-else').textContent(), 'Nothing else leaves this Mac.');
    // Read-only: nothing on the page writes a stored file, and the one Clear asks first.
    const before = await page.evaluate(async (v) => (await window.__marxyHandle.shell.readFile(`/data/versions-${v}.json`)).length, sha);
    await page.click('[data-marxy-clear="ask"]');
    const ask = await page.locator('.marxy-settings-clear-ask').textContent();
    assert.match(ask, /permanent/);
    assert.match(ask, /Your documents are not touched/);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-marxy-clear')), 'cancel', 'Cancel is the default');
    await page.click('[data-marxy-clear="cancel"]');
    assert.equal(await page.evaluate(async (v) => (await window.__marxyHandle.shell.readFile(`/data/versions-${v}.json`)).length, sha), before, 'cancelled: nothing cleared');
    assert.equal(await page.locator('.marxy-settings-clear-ask').count(), 0);
  }, {
    data: {
      '/data/positions.json': ' '.repeat(1024),
      [`/data/versions-${sha}.json`]: '{"version":1}',
      [`/data/versions-${sha}-01`]: 'hello',
    },
  });
});

test('the versions row in Privacy: turning it off writes versions = false and its dot restores the file', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    await category(page, 'privacy');
    await page.locator(`${row('versions')} input[role="switch"]`).uncheck();
    await settle(page);
    assert.match(await config(page), /\nversions = false\n/);
    await page.click(`${row('versions')} [data-marxy-dot]`);
    await settle(page);
    assert.equal(await config(page), CONFIG);
  });
});

test('Advanced opens config.toml itself in Source', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    await category(page, 'advanced');
    await page.click('[data-marxy-advanced="open-source"]');
    await page.waitForFunction(() => document.body.dataset.marxyMode === 'source');
    // The drawer is beside the pane, so there are no panes to give back: config.toml is in the pane.
    assert.equal(await page.evaluate(() => window.__marxyHandle.currentPath()), '/config');
  });
});

test('the panes come back as they were: the reading position survives the round trip, and the text under the page never moved', async () => {
  await withPage(async (page) => {
    await page.evaluate(() => window.__marxyHandle.frame().unfold());
    await settle(page);
    await page.evaluate(() => window.scrollTo(0, 420));
    await settle(page);
    const before = await page.evaluate(() => ({ y: window.scrollY, top: [...document.querySelectorAll('#doc p')].find((p) => p.getBoundingClientRect().top > 0)?.getBoundingClientRect().top }));
    await openByKey(page);
    await category(page, 'reading');
    // A docked drawer closes by its own chord (Esc closes only one over the page).
    await page.keyboard.press('ControlOrMeta+Comma');
    await page.waitForFunction(() => document.querySelector('[data-marxy-settings]') === null);
    await settle(page);
    const after = await page.evaluate(() => ({ y: window.scrollY, top: [...document.querySelectorAll('#doc p')].find((p) => p.getBoundingClientRect().top > 0)?.getBoundingClientRect().top }));
    assert.deepEqual(after, before);
  });
});

test('with no config.toml the page shows the defaults and the first change creates the file', async () => {
  await withPage(async (page) => {
    await openByKey(page);
    assert.match(await page.locator('.marxy-settings-count').textContent(), /nothing changed/);
    await category(page, 'advanced');
    assert.equal(await page.locator('[data-marxy-advanced="open-source"]').isDisabled(), true, 'there is no file to open yet');
    await category(page, 'source');
    await page.locator(`${row('show_whitespace')} input[role="switch"]`).check();
    await settle(page);
    assert.equal(await config(page), 'show_whitespace = true\n');
    await category(page, 'advanced');
    assert.equal(await page.locator('[data-marxy-advanced="open-source"]').isDisabled(), false);
  }, { config: null });
});

test('a hand-written multi-line value survives: resetting External editor takes the whole string out, and a toggle never lands inside an array', async () => {
  const text = 'external_editor = """\ncode --goto {file}\n[not_a_table]\n"""\nmatrix = [\n  [1, 2],\n  [3, 4]\n]\nsize = 22\n';
  await withPage(async (page) => {
    await openByKey(page);
    await search(page, 'external editor');
    await page.click(`${row('external_editor')} [data-marxy-dot]`);
    await settle(page);
    assert.equal(await config(page), 'matrix = [\n  [1, 2],\n  [3, 4]\n]\nsize = 22\n', 'the whole string went, nothing else');
    await search(page, 'whitespace');
    await page.locator(`${row('show_whitespace')} input[role="switch"]`).click();
    await settle(page);
    assert.equal(await config(page), 'matrix = [\n  [1, 2],\n  [3, 4]\n]\nsize = 22\nshow_whitespace = true\n', 'appended after the array, not inside it');
  }, { config: text });
});

test('a config.toml that is not valid TOML is never written to, from any category, and the page says so once', async () => {
  const bad = 'size = 22\nname = "unterminated\n# c\n';
  await withPage(async (page) => {
    await openByKey(page);
    assert.ok((await pillTexts(page)).some((t) => /cannot be read/.test(t) && /nothing will be written|Nothing will be written/.test(t)), (await pillTexts(page)).join(' | '));
    for (const [cat, key, selector] of [['source', 'show_whitespace', 'input[role="switch"]'], ['reading', 'typeset', 'input[role="switch"]']]) {
      await category(page, cat);
      assert.match(await page.locator('.marxy-settings-warning').textContent(), /not valid TOML/, `the warning is under ${cat} too`);
      await page.locator(`${row(key)} ${selector}`).click();
      await settle(page);
      assert.equal(await config(page), bad, `${key}: not a byte written`);
    }
    await search(page, 'whitespace');
    assert.match(await page.locator('.marxy-settings-warning').textContent(), /not valid TOML/, 'and in search results');
    assert.equal((await pillTexts(page)).filter((t) => /cannot be read/.test(t)).length, 1, 'one notice, however many attempts');
  }, { config: bad });
});

test('a measure the reader wrote applies to every kind, over the kind\'s own; unset, each kind keeps its own', async () => {
  const widths = {};
  for (const [name, config] of [['unset', null], ['50', 'measure = 50\n'], ['80', 'measure = 80\n']]) {
    await withPage(async (page) => {
      widths[name] = await page.evaluate(async () => {
        const out = {};
        for (const kind of ['article', 'readme', 'report', 'transcript']) {
          for (const el of document.querySelectorAll('[data-marxy-kind]')) el.setAttribute('data-marxy-kind', kind);
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          out[kind] = document.querySelector('#doc > p').getBoundingClientRect().width;
        }
        return out;
      });
    }, { config });
  }
  for (const kind of ['article', 'readme', 'report', 'transcript']) {
    const ratio = widths['80'][kind] / widths['50'][kind];
    assert.ok(ratio > 1.5 && ratio < 1.7, `${kind}: 80 characters is about 1.6 times 50 (${widths['50'][kind]} px to ${widths['80'][kind]} px)`);
    assert.notEqual(Math.round(widths.unset[kind]), Math.round(widths['50'][kind]), `${kind}: unset is not 50`);
  }
  // Unset, the kinds keep their own measures, read against the 50 in the same kind. Every prose kind has one
  // setting, 66 average characters (packages/theme/default/theme.css).
  const own = { article: 66, readme: 66, report: 66, transcript: 66 };
  for (const [kind, chars] of Object.entries(own)) {
    const effective = (50 * widths.unset[kind]) / widths['50'][kind];
    assert.ok(Math.abs(effective - chars) < 3, `${kind} keeps its own measure unset: about ${chars} characters, measured ${effective.toFixed(1)}`);
  }
});
