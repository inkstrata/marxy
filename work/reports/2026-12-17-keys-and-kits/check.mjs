// Clicks through prototype.html and checks what its window then says. Run from the repository's root:
//   node work/reports/2026-12-17-keys-and-kits/check.mjs [--pictures] [--browser msedge|chrome|chromium]
//   --pictures      also write keys.png, clash.png and kits.png beside this file: the drawn window alone
//   --browser <b>   msedge (default, as the shots tool), chrome or chromium
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// Playwright is the desktop app's dependency, so it is found from there.
const { chromium } = createRequire(path.join(here, '../../../apps/desktop/package.json'))('playwright');

const o = { pictures: false, browser: 'msedge' };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--pictures') o.pictures = true;
  else if (argv[i] === '--browser') o.browser = argv[++i];
  else throw new Error(`unknown option ${argv[i]}`);
}

const browser = await chromium.launch({ ...(o.browser === 'chromium' ? {} : { channel: o.browser }), headless: true });
const page = await browser.newPage({ viewport: { width: 1560, height: 780 }, deviceScaleFactor: o.pictures ? 1.5 : 1 });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const requests = [];
page.on('request', (r) => requests.push(r.url()));
const self = pathToFileURL(path.join(here, 'prototype.html')).href;
await page.goto(self);

let failed = 0;
let n = 0;
const ok = (cond, what) => { n += 1; if (!cond) { failed += 1; console.log('FAIL ' + what); } };
const count = (sel) => page.locator(sel).count();
const text = async (sel) => ((await count(sel)) ? (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim() : '');
const press = async (...keys) => { for (const k of keys) await page.keyboard.press(k); };
const win = () => page.locator('#win').focus();
const toml = () => text('#toml');
// The cursor on a command's row, the row shut.
const toRow = async (id) => {
  await page.locator(`.cr[data-id="${id}"]`).click();
  if (await count('#ropen')) await press('Escape');
};
const pictures = [];
const picture = async (name) => {
  if (!o.pictures) return;
  await page.locator('#win').screenshot({ path: path.join(here, name + '.png') });
  pictures.push(name);
};
const reset = async () => { await page.locator('#reset').click(); await win(); };

// 1. Reading, then `?` opens Keys.
await win();
ok((await count('.col h1')) === 1, 'the window opens on a document');
await press('Shift+Slash');
ok((await count('.keys')) === 1, '? on the page opens Keys');
ok((await text('.tabs')).includes('Keys'), 'Keys has a tab');
ok((await count('.kc[data-key]')) > 60, 'the keyboard is drawn');
ok((await text('.kc[data-key="j"] .cw')) === 'Next', 'the plain layer shows j as Next');
ok((await page.locator('.kc[data-key="g"]').getAttribute('class')).includes('seq'), 'g is marked as a sequence’s first key');

// 2. Layers: a switch, and a modifier held.
await page.locator('#layers [data-layer="Mod"]').click();
ok((await text('.kc[data-key="s"] .cw')).startsWith('Save'), 'the Mod layer shows Ctrl+S as Save');
ok((await page.locator('.kc[data-key="s"]').getAttribute('class')).includes('shared'), 'Ctrl+S is marked shared by design');
await page.locator('#layers [data-layer="Alt"]').click();
ok((await text('.kc[data-key="3"] .cw')) === 'Outline', 'the Alt layer shows the rail’s third button');
ok((await page.locator('.kc[data-key="F4"]').getAttribute('class')).includes('sys'), 'Alt+F4 is the system’s');
await page.locator('#layers [data-layer=""]').click();
await win();
await page.keyboard.down('Control');
ok((await page.locator('.kc.mod[data-mod="Mod"]').first().getAttribute('class')).includes('held'), 'holding Ctrl shows the Mod layer');
ok((await text('.kc[data-key="f"] .cw')) === 'Find', 'held, F reads Find');
await page.keyboard.up('Control');
ok((await text('.kc[data-key="f"] .cw')) === '', 'let go, the plain layer: f is free on the page');

// 3. Find by words, by pressing, by a key on the keyboard.
await page.locator('#kfield').fill('save as');
ok((await count('.cr')) === 1 && (await text('.cr .t')) === 'Save as', 'words find Save as');
await page.locator('#kfield').fill('');
await win();
await press('p', 'Control+Shift+F');
ok((await text('.cr .t')) === 'Search: show the panel', 'pressing Ctrl+Shift+F finds Search');
await press('Escape');
await page.locator('.kc[data-key="t"]').click();
const tRows = await page.locator('.cr .t').allInnerTexts();
ok(tRows.includes('Tick or untick the task') && tRows.includes('Next tab'), 'T on the keyboard lists every command on it, sequences too');
await page.locator('.kc[data-key="t"]').click();

// 4. Change Search's key: refusals, then a chord taken from Replace.
await toRow('left.search');
await press('Enter');
ok((await count('#ropen')) === 1, 'Enter opens the row');
ok((await page.locator('.kc.lit').count()) >= 1, 'the open row lights its key on the keyboard');
await press('c');
ok((await text('#well')) === 'Press the new key', 'c makes the chord a well that listens');
await press('Alt+F4');
ok((await text('#verdict')).includes('Windows keeps Alt+F4'), 'Alt+F4 is refused: Windows keeps it');
await press('Alt+3');
ok((await text('#verdict')).includes('rail') && (await text('#verdict')).includes('Kits'), 'Alt+3 is refused: the rail’s, arranged in Kits');
await press('Control+Shift+F');
ok((await text('#verdict')).includes('already'), 'Ctrl+Shift+F is Search’s already');
await press('Control+S');
ok((await text('#verdict')).includes('takes it from both'), 'Ctrl+S is shared by design: Enter would take it from both');
await press('Tab');
ok((await text('#verdict')).includes('every list'), 'Tab is the lists’');
await press('Control+Alt+F');
ok((await text('#verdict')).includes('Replace') && (await page.locator('#verdict').getAttribute('class')).includes('taken'), 'Ctrl+Alt+F is Replace’s: taken');
await picture('clash');
await press('Enter');
ok((await count('#well')) === 0, 'Enter keeps it');
ok((await text('.cr[data-id="left.search"] .ch')).includes('Ctrl+Alt+F'), 'Search has Ctrl+Alt+F');
ok((await count('.cr[data-id="left.search"] .ck.old')) === 1, 'Marxy’s Ctrl+Shift+F is shown struck');
ok((await count('.cr[data-id="view.replace"] .ck:not(.old)')) === 0 && (await count('.cr[data-id="view.replace"] .ck.old')) === 1, 'Replace has none: Marxy’s Ctrl+Alt+F struck');
ok((await text('#notice')).includes('Replace has none'), 'a notice says what was taken');
ok((await page.locator('#layers .on').innerText()) === 'Ctrl+Alt' && (await page.locator('.kc[data-key="f"]').getAttribute('class')).includes('mine'), 'the keyboard follows the kept chord: F in Ctrl+Alt, yours');
await picture('keys');
ok((await toml()).includes('"left.search" = "Mod+Alt+f"') && (await toml()).includes('"view.replace" = []'), 'both lines are written to [keys]');
await page.locator('#notice [data-act="undo"]').click();
ok(!(await toml()).includes('[keys]'), 'Undo puts both back');

// 5. A sequence, a single key refused, a free chord.
await win();
await toRow('tab.reopen');
await press('Enter', 'a', 'g', 'x');
ok((await text('#well')) === 'g x' && (await page.locator('#verdict').getAttribute('class')).includes('free'), 'g then x is a free sequence');
await press('Enter');
ok((await text('.cr[data-id="tab.reopen"] .ch')).includes('g x'), 'the sequence is added');
await press('a', 't', 'x');
ok((await text('#verdict')).includes('Tick'), 't x is refused: t is Tick’s alone');
await press('Escape');
ok((await count('#well')) === 0, 'Esc leaves the row as it was');
await press('a', 'Control+Alt+J');
ok((await text('#verdict')).includes('free'), 'Ctrl+Alt+J is free');
await press('Enter');
await page.locator('#viewf [data-viewf="yours"]').click();
ok((await count('.cr')) === 1, 'Yours lists the one command changed');
await page.locator('#layers [data-layer="Mod+Alt"]').click();
ok((await page.locator('.kc[data-key="j"]').getAttribute('class')).includes('mine'), 'the keyboard marks yours');
await page.locator('#viewf [data-viewf="clash"]').click();
ok((await text('.empty')).startsWith('None'), 'no clash that is not meant');
await page.locator('#viewf [data-viewf="all"]').click();
await page.locator('#layers [data-layer="Mod"]').click();
await win();
await press('f');
ok((await page.locator('#board').getAttribute('class')).includes('folded'), 'f folds the keyboard');
await press('f');

// 6. The Mac.
await page.locator('#plat [data-v="mac"]').click();
ok((await text('.cr[data-id="document.save"] .ch')).includes('⌘S'), 'on a Mac, Mod is ⌘');
await toRow('left.search');
await press('Enter', 'c', 'Alt+E');
ok((await text('#verdict')).includes('Option+E types'), 'on a Mac, Option+E types a character: refused');
await press('Escape');
await page.locator('#plat [data-v="win"]').click();

// 7. Kits: from the rail's right-click.
await reset();
await page.locator('#rail [data-rail="places"]').click({ button: 'right' });
ok((await text('#menu')).includes('Arrange the rail'), 'a right-click on the rail offers Arrange the rail');
await page.locator('#menu [data-act="open-kits"]').click();
ok((await count('#kits')) === 1, 'Kits opens in the Drawer');
ok((await text('#kits .phead')).includes('8 on the rail · 1 off'), 'its head counts the rail');
const railOrder = async () => page.locator('#rail .rb[data-rail]').evaluateAll((els) => els.map((e) => e.dataset.rail));
ok((await railOrder()).slice(0, 8).join() === 'places,metadata,outline,links,search,transforms,export,versions', 'the rail as Marxy has it');
await page.locator('.krow[data-kit="search"]').click();
await win();
await press('Alt+ArrowUp', 'Alt+ArrowUp', 'Alt+ArrowUp');
ok((await railOrder()).slice(0, 5).join() === 'places,search,metadata,outline,links', 'Alt+↑ three times moves Search up the real rail');
ok((await text('.krow[data-kit="search"] .altc')).includes('Alt+2'), 'Search’s row says Alt+2');
ok((await text('#rail [data-rail="search"] .altn')) === '2', 'and so does its button');
ok((await toml()).includes('rail = ["places", "-", "search", "metadata"'), 'rail is written, the rule kept where it stood');
await press('Enter');
ok((await text('#kopen')).includes('Ctrl+Shift+F') && (await text('#kopen')).includes('Alt+2'), 'an open kit lists its keys, its Alt+N first');
await picture('kits');
await press('Escape');
await press('Space');
ok((await count('.krow[data-sec="off"][data-kit="search"]')) === 1, 'Space takes Search off the rail');
ok(!(await railOrder()).includes('search'), 'its button goes');
await press('Space');
ok((await railOrder()).includes('search'), 'Space puts it back');
await page.locator('.krow[data-kit="notes"]').click();
await win();
await press('s');
ok((await railOrder()).includes('notes') && (await toml()).includes('proposals = { notes = true }'), 's switches Notes on: a button, and proposals');
await press('Enter');
ok((await count('#kopen [data-act="its-keys"]')) === 1, 'an open row offers Its keys');
await page.locator('#kopen [data-act="its-keys"]').click();
const notesRows = await page.locator('.cr .t').allInnerTexts();
ok((await count('.keys')) === 1 && notesRows.length === 3 && notesRows.includes('Write a note on the part, in the margin'), 'Its keys opens Keys at Notes’ commands');
await page.locator('#show [data-v="kits"]').click();
await press('0');
ok(!(await toml()).includes('rail ='), '0 is Marxy’s order: rail taken out');

ok(errors.length === 0, 'no error: ' + errors.join(' | '));
ok(requests.every((u) => u.startsWith('file:')), 'nothing asked of the network');
await browser.close();
console.log(`${n - failed} of ${n} checks pass${pictures.length ? `; pictures: ${pictures.join(', ')}` : ''}`);
process.exit(failed ? 1 : 0);
