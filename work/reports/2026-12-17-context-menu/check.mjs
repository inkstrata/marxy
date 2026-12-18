// Right-clicks through prototype.html and checks the menus its window then opens. Run from the repository's root:
//   node work/reports/2026-12-17-context-menu/check.mjs [--pictures] [--browser msedge|chrome|chromium]
//   --pictures      also write menus.png, page.png, second.png and fields.png beside this file: the drawn window
//                   alone, reduced to 256 colours with Pillow through uv when uv is there
//   --browser <b>   msedge (default, as the shots tool), chrome or chromium
import { spawnSync } from 'node:child_process';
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
const ok = (cond, what) => { n += 1; if (!cond) { failed += 1; console.log('FAIL ' + what + (errors.length ? ' [' + errors.join(' | ') + ']' : '')); } };
const count = (sel) => page.locator(sel).count();
const text = async (sel) => ((await count(sel)) ? (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim() : '');
const press = async (...keys) => { for (const k of keys) await page.keyboard.press(k); };
// The open menu as data: its head, its rows (title, key, grey), its rules, its box in the window's pixels.
// Every menu seen is held to section 2's rule: no two groups of one kind.
const twice = [];
const menu = async () => {
  const m = await menuRaw();
  if (m) { const g = m.groups.filter(Boolean); if (new Set(g).size !== g.length) twice.push(`${m.head}: ${g.join(',')}`); }
  return m;
};
const groupOf = (m, t) => m?.rows.find((r) => r.t === t)?.g;
const menuRaw = () => page.evaluate(() => {
  const m = document.querySelector('#menu');
  if (m.hidden) return null;
  const w = document.querySelector('#win').getBoundingClientRect();
  const b = m.getBoundingClientRect();
  const rows = [...m.querySelectorAll('.mi')].map((r) => ({ t: r.querySelector('.mt').textContent, k: r.querySelector('.mk')?.textContent ?? '', off: r.classList.contains('off'), note: r.classList.contains('note'), g: r.dataset.g }));
  return { head: m.querySelector('.mh')?.textContent ?? null, rows, titles: rows.map((r) => r.t), rules: m.querySelectorAll('.mr').length, wk: m.classList.contains('wk'), groups: (m.dataset.groups ?? '').split(','),
    cur: m.querySelector('.mi.cur .mt')?.textContent ?? null, left: b.left - w.left, top: b.top - w.top, right: b.right - w.left, bottom: b.bottom - w.top };
});
const shut = async () => { if (await menu()) await press('Escape'); };
const rc = async (sel, opts = {}) => { await shut(); await page.locator(sel).first().click({ button: 'right', ...opts }); return menu(); };
const has = (m, ...titles) => !!m && titles.every((t) => m.titles.includes(t));
const keyOf = (m, t) => m?.rows.find((r) => r.t === t)?.k;
const pictures = [];
const picture = async (name) => {
  if (!o.pictures) return;
  await page.locator('#win').screenshot({ path: path.join(here, name + '.png') });
  pictures.push(name);
};
const reset = async () => { await shut(); await page.locator('#reset').click(); };
const bench = async (id, v) => { await page.locator(`#${id} [data-v="${v}"]`).click(); };
const select = (sel, from, to) => page.evaluate(([sel, from, to]) => {
  const el = document.querySelector(sel);
  el.scrollIntoView({ block: 'center' });
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const node = walk.nextNode();
  const r = document.createRange();
  r.setStart(node, from); r.setEnd(node, to);
  getSelection().removeAllRanges(); getSelection().addRange(r);
  const b = r.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, text: r.toString() };
}, [sel, from, to]);

// 1. Nothing is dead: a grid of 12 by 8 right-clicks over the window, each opens a menu.
const box = await page.locator('#win').boundingBox();
const dead = [];
let headed = 0;
for (let j = 0; j < 8; j++) {
  for (let i = 0; i < 12; i++) {
    const x = box.x + 8 + (i * (box.width - 16)) / 11, y = box.y + 8 + (j * (box.height - 16)) / 7;
    await shut();
    await page.mouse.click(x, y, { button: 'right' });
    const m = await menu();
    if (!m) dead.push(`${Math.round(x - box.x)},${Math.round(y - box.y)}`);
    else if (m.head) headed += 1;
  }
}
ok(dead.length === 0, `every one of 96 points opens a menu (dead: ${dead.join(' ')})`);
ok(headed === 96 - dead.length, 'every menu of the grid has a head');
await reset();

// 2. The frame.
let m = await rc('#rail [data-a="search"]');
ok(m?.head === 'Search' && keyOf(m, 'Open') === 'Alt+2' && has(m, 'Its keys', 'Take off the rail', 'Arrange the rail…') && m.rules === 3, 'a rail button: its kit, Open on Alt+2, four groups');
m = await rc('#rail [data-m="look"]');
const look = m?.head === 'Look' && has(m, 'Open the Studio', 'Night', 'Reset', 'Arrange the rail…') && m.rules === 1;
m = await rc('#rail [data-m="settings"]');
ok(look && m?.head === 'Settings' && keyOf(m, 'Open') === 'Ctrl+,' && has(m, 'Edit config.toml'), 'Look and Settings at the rail’s foot: their own rows, then Arrange');
m = await rc('#rail', { position: { x: 22, y: 330 } });
ok(m?.head === 'Rail' && m.titles[0] === 'Arrange the rail…' && has(m, 'New', 'Open…', 'The page alone'), 'the rail’s empty stretch: Arrange, then the window’s');
ok(!has(m, 'Keys'), 'the window’s Keys row waits for its page: left out');
m = await rc('.phead b');
ok(m?.head === 'Places' && has(m, 'Sort by…', 'Hide the left section', 'Arrange the rail…') && keyOf(m, 'Hide the left section') === 'Ctrl+B', 'a panel’s head: its own menu, the left section, Arrange');
await shut();
await page.locator('#pmore').click();
m = await menu();
const more = m?.head === 'Places';
m = await rc('.pempty');
ok(more && m?.head === 'Places', '⋯ on a left click and the panel’s empty body: the head’s menu');
m = await rc('.prow[data-a="install.md"]');
ok(m?.head === 'install.md' && m.titles[0] === 'Open' && keyOf(m, 'Open') === 'o' && keyOf(m, 'Copy path') === 'c' && keyOf(m, 'Open beside') === 'O', 'a file row: the file menu, Open first, the row’s letters');
ok(!has(m, 'Show in Places') && has(m, 'Compare with README.md', 'Reveal in Explorer') && m.rules >= 3, 'in Places: no Show in Places; Compare and Reveal; groups ruled');
ok(m.rows.length <= 12, 'at most twelve rows');
ok(keyOf(m, 'Export…') === 'e' && m.titles.indexOf('Export…') === m.titles.indexOf('Copy link') + 1 && groupOf(m, 'Export…') === 'copy', 'Places: Export… on e in the Copy group, after Copy link');
ok((await text('.prow.cur .nm')) === 'install.md' && (await text('#took')).startsWith('install.md'), 'the right-click made the row the cursor row; the bench says what was taken');
await picture('menus');
m = await rc('.prow[data-a="README.md"]');
ok(has(m, 'Save', 'Discard changes') && !has(m, 'Compare with README.md'), 'the open file with changes: Save and Discard; no Compare with itself');
m = await rc('.prow[data-a="notes/"]');
ok(m?.head === 'notes/' && m.titles[0] === 'Open in columns' && has(m, 'Search here') && !has(m, 'Read as…'), 'a folder: Open in columns, Search here, no Read as');
m = await rc('#pfoot');
ok(m?.head === 'notes/', 'the panel’s foot: the cursor row’s menu');
m = await rc('#pfind');
ok(has(m, 'Undo', 'Cut', 'Paste', 'Select all', 'Match case', 'Whole words') && m.rules === 3, 'the find field: Marxy’s field menu with its own rows');

// Ticked rows.
await shut();
await page.locator('.prow[data-a="install.md"]').click();
await press('Space', 'ArrowDown', 'Space', 'ArrowDown', 'Space');
const ticked = await count('.prow.ticked');
m = await rc('.prow[data-a="plan.md"]');
ok(ticked === 3 && m?.head === '3 files' && has(m, 'Open all', 'Copy paths', 'Unpin') && !has(m, 'Compare them'), 'three ticked: the many-files menu; Compare them left out');
await shut();
await page.locator('.prow[data-a="photo.jpg"]').click();
await press('Space');
m = await rc('.prow[data-a="install.md"]');
ok(m?.head === '2 files' && has(m, 'Compare them'), 'two ticked: Compare them');
await reset();

// Tabs.
m = await rc('.tab[data-a="README.md"]');
ok(m?.head === 'README.md' && m.titles[0] === 'Show' && keyOf(m, 'Close') === 'Alt+W' && has(m, 'Close others', 'Close to the right') && m.rows.length <= 12, 'a tab: Show first, Close on Alt+W, the others, at most twelve rows');
m = await rc('.tab[data-a="plan.md"]');
const view = m?.rows.filter((r) => r.g === 'view').map((r) => r.t).join();
ok(groupOf(m, 'Keep as a tab') === 'else' && view === 'Close,Close others,Close to the right,Reopen the closed tab' && m.rows.length <= 12,
  'a glance tab: Keep as a tab in Elsewhere; This view is Close, Close others, Close to the right, Reopen, kept past twelve');
m = await rc('.tabs .tend');
const tend = m?.head === 'Tabs' && has(m, 'New', 'Open…', 'All tabs…', 'Split this document');
m = await rc('#tplus');
ok(tend && m?.head === 'Tabs', 'the tab row’s end and its +: Tabs');
await shut();
await page.locator('#tall').click();
m = await menu();
ok(has(m, 'README.md', 'install.md', 'plan.md'), 'the all-tabs button lists the tabs on a left click');

// The page's head.
m = await rc('.nb[title="Back"]');
ok(m?.head === 'README.md' && m.titles.slice(0, 2).join() === 'Back,Forward' && groupOf(m, 'Read') === 'view' && has(m, 'Source', 'Copy path'), 'Back: Back, Forward first, the file menu, Read and Source in This view');
m = await rc('.crumbs [data-a="Dev/"]');
ok(m?.head === 'Dev/' && has(m, 'Open in columns', 'Search here', 'Copy path', 'Show in Places'), 'a folder crumb: the folder’s menu');
m = await rc('.chip[data-m="kind"]');
ok(m?.head === 'Read as Markdown' && m.titles[0] === 'Read as…' && m.rows.some((r) => r.note) && !m.rows[0].note, 'the kind chip: Read as…, then a note row, never first');
m = await rc('.chip.un');
ok(m?.titles.join() === 'Save,Read changes,Discard changes', 'the unsaved chip: Save, Read changes, Discard changes');
m = await rc('.spine [data-a="Install"]');
ok(m?.head === 'Section · Install' && has(m, 'Go to it', 'Copy section', 'Fold it'), 'a spine tick: its heading');
m = await rc('#notice');
ok(m?.head?.startsWith('Saved README.md') && has(m, 'Show', 'Copy its text', 'Dismiss'), 'a notice: its button, Copy its text, Dismiss');
m = await rc('.divider');
ok(m?.head === 'Panes' && has(m, 'Even them', 'Widen this', 'Close the other pane'), 'the divider: Panes');
m = await rc('.foot [data-a="UTF-8"]');
ok(has(m, 'Markdown', 'UTF-8', 'New'), 'a foot item: the foot’s items, then the window’s');
m = await rc('.foot', { position: { x: 700, y: 12 } });
ok(m?.head === 'Marxy' && has(m, 'New', 'Open…', 'Reopen the closed tab', 'Split this document', 'All actions…') && m.rules === 3, 'the empty foot: the window’s menu in four groups');

// 3. The page.
m = await rc('#install');
ok(m?.head === 'Section · Install' && keyOf(m, 'Edit') === 'e' && has(m, 'Copy as…', 'Fold', 'All actions…'), 'a heading: Section · Install');
ok((await count('#install.taken')) === 1, 'the heading is outlined: taken');
m = await rc('.art [data-m="lfile"]');
ok(m?.head === 'install.md' && m.titles[0] === 'Go' && has(m, 'Open beside', 'Copy address', 'Copy source', 'Show in Places', 'Edit') && m.rules === 4, 'a link to a file: Go first, its target’s verbs');
ok((await count('.art [data-m="lfile"].taken')) === 1, 'the link is selected, not followed');
await picture('page');
m = await rc('.art [data-m="lweb"]');
ok(m?.head === 'example.org' && m.titles[0] === 'Open in the browser', 'a web link: Open in the browser');
m = await rc('.art [data-m="lin"]');
ok(m?.head === '#install' && m.titles[0] === 'Go', 'a link inside the document: Go');
m = await rc('.art figure');
ok(m?.head === 'photo.jpg' && has(m, 'Open the image', 'Reveal in Explorer'), 'an image: its file');
m = await rc('.art pre');
ok(m?.head === 'Code block, json' && has(m, 'Copy clean', 'Copy the command', 'Read part'), 'a code block');
m = await rc('.art table td');
ok(m?.head === 'Table' && has(m, 'Copy as TSV', 'Align the pipes'), 'a table');
m = await rc('.tasks li');
ok(m?.head === 'Task' && keyOf(m, 'Tick') === 'Space', 'a task: Tick on Space');
m = await rc('.art blockquote');
ok(m?.head === 'Quotation' && has(m, 'Copy rich', 'Dedupe the lines'), 'a quotation');
m = await rc('.mnote');
ok(m?.head === 'Note' && has(m, 'Edit the note', 'Reply', 'Remove it'), 'a margin note');
m = await rc('.art .col', { position: { x: 8, y: 300 } });
ok(m?.head === 'README.md' && has(m, 'Copy all as…', 'Find', 'Export…') && keyOf(m, 'Find') === 'Ctrl+F', 'the margin: the document’s menu');

// A selection is kept; outside it, the block is taken.
await shut();
const s = await select('.art p', 0, 23);
await page.mouse.click(s.x, s.y, { button: 'right' });
m = await menu();
ok(m?.head === 'Selected text' && has(m, 'Copy', 'Copy plain', 'Copy Markdown', 'Copy as…', 'Find this', 'Note', 'All actions…'), 'inside a selection: the selection’s menu');
ok((await page.evaluate(() => getSelection().toString())) === s.text, 'the selection is kept');
const before = { left: m.left, top: m.top };
await page.locator('#menu .mi', { hasText: 'Copy as…' }).click();
m = await menu();
ok(m?.head === '‹ Copy as' && has(m, 'Markdown', 'HTML'), 'Copy as… opens a second menu, its head led by a back mark');
ok(Math.abs(m.left - before.left) < 1 && Math.abs(m.top - before.top) < 1, 'in the first one’s place');
await picture('second');
await press('ArrowLeft');
m = await menu();
ok(m?.head === 'Selected text' && m.cur === 'Copy as…', '← goes back to the first, on the row it left');
await press('Enter');
await press('Backspace');
ok((await menu())?.head === 'Selected text', 'Backspace goes back too');
await press('Enter', 'Escape');
ok((await menu()) === null, 'Esc closes both');
await shut();
await page.mouse.click(s.x, s.y + 60, { button: 'right' });
ok((await page.evaluate(() => getSelection().toString())) === '' && (await count('.art .taken')) === 1, 'outside the selection: the block under the pointer is taken');

// 4. The menu's keys.
m = await rc('.foot', { position: { x: 700, y: 12 } });
ok(m.cur === 'New', 'the first row is the cursor');
await press('ArrowDown');
ok((await menu()).cur === 'Open…', '↓ moves');
await press('End');
const end = (await menu()).cur;
await press('Home');
ok(end === 'All actions…' && (await menu()).cur === 'New', 'End: the last; Home: the first');
await press('ArrowUp');
ok((await menu()).cur === 'All actions…', '↑ from the first wraps to the last');
await press('Home', 'ArrowDown', 'ArrowDown', 'Enter');
ok((await menu()) === null && (await text('#notice .nt')).startsWith('Would reopen the closed tab'), 'Enter runs the row: a notice says what it would do');
await page.locator('.foot').click({ button: 'right', position: { x: 700, y: 12 } });
await press('Tab');
ok((await menu()) === null, 'Tab closes');
await page.locator('.foot').click({ button: 'right', position: { x: 700, y: 12 } });
await press('x');
ok((await menu()) === null, 'any other key closes');
await rc('.prow[data-a="install.md"]');
await press('o');
ok((await menu()) === null && (await text('#notice .nt')) === 'Would open install.md in this pane', 'o on a row’s menu closes it and opens the row');
m = await rc('.prow[data-a="install.md"]');
await press('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown');
ok((await menu()).cur === 'Read as…', '↓ reaches Read as…');
await press('Space');
ok((await menu())?.head === '‹ Read as' && has(await menu(), 'Markdown', 'Bytes'), 'Space runs it: Read as… in place');
await press('Escape');

// Placement: flipped to stay inside the window.
await shut();
await page.mouse.click(box.x + box.width - 6, box.y + box.height - 6, { button: 'right' });
m = await menu();
ok(m && m.right <= 1200 && m.bottom <= 720 && m.left >= 0 && m.top >= 0, 'at the bottom right corner the menu flips left and up, inside the window');
await shut();
await page.mouse.click(box.x + box.width - 30, box.y + 50, { button: 'right' });
m = await menu();
ok(m && m.right <= 1200 && m.top >= 50, 'at the right edge it flips left, below the pointer');

// The menu key and Shift+F10.
await shut();
await page.locator('.tab[data-a="install.md"]').focus();
await press('Shift+F10');
m = await menu();
const tabBox = await page.locator('.tab[data-a="install.md"]').boundingBox();
ok(m?.head === 'install.md' && m.top >= tabBox.y + tabBox.height - box.y - 1, 'Shift+F10 on a focused tab: its menu, under it');
await shut();
await page.locator('.prow[data-a="plan.md"]').click();
await press('ContextMenu');
m = await menu();
ok(m?.head === 'plan.md', 'the menu key in Places: the cursor row’s menu');
await press('Escape');
await press('Enter');
ok((await menu())?.head === 'plan.md', 'Enter on a row opens the same menu');
await shut();
await page.locator('#art').focus();
await select('.art blockquote', 2, 20);
await press('Shift+F10');
ok((await menu())?.head === 'Selected text', 'Shift+F10 on the page with a selection: the selection’s menu');

// 5. Viewers.
await reset();
m = await rc('#srcEd');
ok(has(m, 'Undo', 'Redo', 'Cut', 'Copy', 'Paste', 'Select all', 'Search the place', 'Fold here', 'Show on the page', 'Line numbers', 'Whitespace') && m.groups.join() === 'do,copy,find,change,view', 'Source: Marxy’s menu, its five groups in order');
ok(!has(m, 'Find this') && !has(m, 'Copy as…'), 'without a selection, Find this and Copy as… are left out');
await shut();
const ss = await select('#srcEd', 2, 9);
await page.mouse.click(ss.x, ss.y, { button: 'right' });
m = await menu();
ok(has(m, 'Find this', 'Copy as…') && (await page.evaluate(() => getSelection().toString())) === ss.text, 'with one, they are there, and the selection is kept');
ok(m.titles.slice(0, 11).join() === 'Undo,Redo,Cut,Copy,Paste,Copy as…,Find this,Search the place,Select all,Fold here,Show on the page' && m.titles.at(-1) === 'All actions…', 'Source with a selection: the README’s order; past twelve, its view rows wait in All actions…');
await picture('fields');
await bench('right', 'image');
m = await rc('.imgv .pic');
ok(m?.head === 'photo.jpg' && keyOf(m, 'Fit') === '0' && groupOf(m, 'Copy the image') === 'copy' && groupOf(m, 'Copy path') === 'copy' && m.titles.indexOf('Copy path') === m.titles.indexOf('Copy the image') + 1 && m.groups.join() === 'do,else,copy,find,view', 'the image viewer: the file’s rows join its groups: one Copy group, the image first');
await bench('right', 'hex');
m = await rc('.hb8 [data-a="18"]');
ok(m?.head === 'Byte 0x0012' && has(m, 'Copy as hex', 'Copy the offset', 'Go to offset…', 'Copy path'), 'the hex viewer: a byte');
await bench('right', 'archive');
m = await rc('.arow[data-a="guide/getting-started/intro.md"]');
ok(m?.head === 'docs.zip/…/intro.md' && has(m, 'Copy path in the archive', 'Filter by this kind') && (await count('.arow.cur')) === 1, 'an archive entry: the path cut in its middle, the entry’s verbs; it is the cursor row');
await bench('right', 'sheet');
m = await rc('.grid td[data-a="B4"]');
ok(m?.head === 'Cell B4' && has(m, 'Copy', 'Copy as…', 'Sort by…', 'Its column’s figures', 'Jump to source') && (await count('.grid td.taken')) === 1, 'a sheet’s cell: the table lens’s cell menu; the cell is taken');
await bench('right', 'columns');
m = await rc('.crow[data-a="install.md"]');
ok(m?.head === 'install.md' && m.titles.slice(0, 3).join() === 'Open,Glance,Open beside' && !has(m, 'Show in columns'), 'a column’s row: Open, Glance, Open beside; no Show in columns');
await bench('right', 'source');

// 6. The Line.
await shut();
await page.locator('#win').focus();
await press('Control+P');
ok((await count('#line:not([hidden]) .lrow')) === 3, 'Ctrl+P opens the Line');
m = await rc('.lrow[data-a="1"]');
const lfile = m?.head === 'install.md' && m.titles[0] === 'Open' && (await count('.lrow.cur[data-a="1"]')) === 1;
m = await rc('.lrow[data-a="0"]');
ok(lfile && m?.head === 'Split this document' && keyOf(m, 'Run') === 'Enter', 'the Line’s rows: a file row’s file menu (the row the cursor), a command row’s Run');
m = await rc('#lq');
ok(has(m, 'Paste', 'Clear'), 'the Line’s field: the field menu with Clear');
await shut();
await page.locator('#lq').focus();
await press('Escape');
ok((await count('#line[hidden]')) === 1, 'Esc closes the Line');

// 7. Decisions.
await bench('m4', 'off');
m = await rc('.prow[data-a="install.md"]');
ok(m && m.head === null, 'M4 none: no head');
await bench('m4', 'on');
await bench('m5', 'grey');
m = await rc('.prow[data-a="README.md"]');
ok(m?.rows.some((r) => r.t === 'Compare with README.md' && r.off), 'M5 grey: Compare with itself drawn grey');
await press('End');
ok((await menu()).cur !== 'Compare with README.md', 'a grey row is never the cursor');
m = await rc('.prow[data-a="install.md"]');
ok(m?.rows.some((r) => r.t === 'Save' && r.off) && m.rows.filter((r) => !r.off).length <= 12, 'M5 grey: Save without changes drawn grey; grey rows are not counted in the twelve');
await bench('m5', 'out');
await bench('m7', 'today');
m = await rc('.tab[data-a="install.md"]');
const words = has(m, 'Copy its path', 'Close the others', 'Close the tabs to the right');
m = await rc('.foot', { position: { x: 700, y: 12 } });
ok(words && has(m, 'New file', 'Open file…'), 'M7 today’s words: Copy its path, Close the others, the commands’ whole titles');
await bench('m7', 'new');

// 8. Today.
await bench('when', 'today');
m = await rc('.prow[data-a="install.md"]');
const deadRow = m === null && (await text('#took')).startsWith('nothing');
m = await rc('.divider');
ok(deadRow && m === null, 'today: a Places row and the divider open nothing');
m = await rc('#pfind');
const wkField = m?.wk && has(m, 'Cut', 'Copy', 'Paste', 'Select all', 'Search the web for “Marxy”');
m = await rc('#srcEd');
ok(wkField && m?.wk, 'today: the find field and Source show WebKit’s menu');
m = await rc('.tab[data-a="README.md"]');
ok(m && m.head === null && m.rules === 0 && has(m, 'Copy its path', 'Close the others'), 'today: the tab’s flat menu, today’s words, no head');
m = await rc('#rail [data-a="search"]');
ok(m?.titles.join() === 'Arrange the rail…', 'today: the rail’s one row');
m = await rc('.art [data-m="lfile"]');
ok(m?.titles.join() === 'Copy source,Jump to source', 'today: a link offers Copy source and Jump to source, no Go');
await bench('when', 'after');

ok(twice.length === 0, 'no menu seen, the grid’s and the viewers’ among them, has two groups of one kind: ' + twice.join(' | '));
ok(errors.length === 0, 'no error: ' + errors.join(' | '));
ok(requests.every((u) => u === self), 'nothing asked of the network but the page itself');
await browser.close();

// The pictures, reduced to 256 colours.
let reduced = '';
if (pictures.length) {
  const files = pictures.map((p) => path.join(here, p + '.png'));
  const py = "from PIL import Image; import sys; [Image.open(p).convert('RGB').quantize(256).save(p, optimize=True) for p in sys.argv[1:]]";
  const r = spawnSync('uv', ['run', '--quiet', '--with', 'pillow', 'python', '-c', py, ...files], { stdio: 'inherit' });
  reduced = r.status === 0 ? ', reduced to 256 colours' : ' (not reduced: uv or Pillow failed)';
}
console.log(`${n - failed} of ${n} checks pass${pictures.length ? `; pictures: ${pictures.join(', ')}${reduced}` : ''}`);
process.exit(failed ? 1 : 0);
