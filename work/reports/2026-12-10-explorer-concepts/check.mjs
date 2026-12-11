// Clicks through prototype.html and checks what each drawing then says. Run from the repository's root:
//   node work/reports/2026-12-10-explorer-concepts/check.mjs [--pictures] [--scale <n>] [--browser msedge|chrome|chromium]
//   --pictures      also write one picture of the drawn window for each concept, and of the first cut, beside this file
//   --scale <n>     device pixels per CSS pixel in the pictures (default 1)
//   --browser <b>   msedge (default, as the shots tool), chrome or chromium
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// Playwright is the desktop app's dependency, so it is found from there.
const { chromium } = createRequire(path.join(here, '../../../apps/desktop/package.json'))('playwright');

const o = { pictures: false, scale: 1, browser: 'msedge' };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--pictures') o.pictures = true;
  else if (argv[i] === '--scale') o.scale = Number(argv[++i]);
  else if (argv[i] === '--browser') o.browser = argv[++i];
  else throw new Error(`unknown option ${argv[i]}`);
}

const browser = await chromium.launch({ ...(o.browser === 'chromium' ? {} : { channel: o.browser }), headless: true });
const page = await browser.newPage({ viewport: { width: 1560, height: 1000 }, deviceScaleFactor: o.scale });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
const requests = [];
page.on('request', (r) => requests.push(r.url()));
await page.goto(pathToFileURL(path.join(here, 'prototype.html')).href);

let failed = 0;
let n = 0;
const ok = (cond, what) => { n += 1; if (!cond) { failed += 1; console.log('FAIL ' + what); } };
const count = (sel) => page.locator(sel).count();
const has = async (sel) => (await count(sel)) > 0;
// In the page and visible: what a reader would see. `has` alone is for saying a thing is gone.
const sees = async (sel) => (await count(sel)) > 0 && page.locator(sel).first().isVisible();
const flat = (s) => s.replace(/\s+/g, ' ').trim();
const text = async (sel) => ((await count(sel)) ? flat(await page.locator(sel).first().innerText()) : '');
// An SVG has no innerText: its words are read as they are written.
const drawnText = (sel) => page.locator(sel).first().evaluate((e) => e.textContent);
const texts = (sel) => page.locator(sel).evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
const width = (sel) => page.locator(sel).first().evaluate((e) => Math.round(e.getBoundingClientRect().width));
// The sheet's own state: one computer, one folder, one cursor, shared by every drawing.
const state = () => page.evaluate(() => ({ view: S.view, dev: S.dev, path: S.path.join('/'), cur: S.cur, glance: S.glance, hidden: S.hidden, keep: S.keep.slice() }));
const show = async (id) => {
  await page.evaluate((v) => { location.hash = v; }, id);
  await page.waitForFunction((v) => S.view === v && document.querySelector('#stage').childElementCount > 0, id);
};
// A printable key is typed, so that . and [ reach the page as themselves.
const press = async (...keys) => { for (const k of keys) { if (k.length === 1 && k !== ' ') await page.keyboard.type(k); else await page.keyboard.press(k === ' ' ? 'Space' : k); } };
// Straight to a folder, by the sheet's own move, where walking there would only repeat earlier checks.
const jump = (names, cur) => page.evaluate(([p, c]) => { goTo(p, c); render(); }, [names, cur || null]);
const start = async () => { await press('h'); await page.evaluate(() => { S.glance = true; S.quick = false; S.hidden = false; S.open = []; S.weigh = null; S.width = 1200; render(); }); };
const device = async (id) => { await page.locator(`#bench [data-act="dev"][data-dev="${id}"]`).click(); };
const picture = async (name) => { if (o.pictures) await page.locator('#win').screenshot({ path: path.join(here, name + '.png') }); };
const NOTE = '2026-12-01 on margins.md';
const HOME = ['C:', 'Users', 'reader'];

// 1. the sheet at start
ok((await page.title()) === 'Marxy explorer concepts', 'the page is titled');
const ids = await page.evaluate(() => CONCEPTS.map((c) => c.id));
ok(ids.length === 15 && new Set(ids).size === 15, 'fifteen concepts, each with its own name');
ok((await count('#bench .brow')) === 18, 'the bench lists them, and three rows of synthesis');
ok((await texts('#bench h2')).slice(0, 4).map((t) => t.split(' Rail')[0]).join('|') === 'COLUMNS|NOT COLUMNS|PAST THE FENCES|SYNTHESIS', 'in three groups, then the synthesis');
const groups = await page.evaluate(() => CONCEPTS.reduce((g, c) => { g[c.group] = (g[c.group] || 0) + 1; return g; }, {}));
ok(groups.Columns === 6 && groups['Not columns'] === 7 && groups['Past the fences'] === 2, 'six in columns, seven not, two past the fences');
let s = await state();
ok(s.view === 'finder' && s.cur === NOTE && s.path === [...HOME, 'Documents', 'Notes', '2026'].join('/'), 'it starts on the first concept, the cursor on a note in Notes');
ok((await text('#where')) === 'C:\\Users\\reader\\Documents\\Notes\\2026\\' + NOTE, 'the bench says where the cursor is, as this computer writes a path');
ok(await page.evaluate(() => document.documentElement.dataset.look === 'night'), 'in the night look');

// 2. every concept: its route, its window, the places it says it takes, and the cursor carried over
const takes = await page.evaluate(() => Object.fromEntries(CONCEPTS.map((c) => [c.id, c.takes])));
const names = await page.evaluate(() => Object.fromEntries(CONCEPTS.map((c) => [c.id, c.no + ' ' + c.name])));
for (const id of ids) {
  await show(id);
  ok((await text('#bench .brow.on .nm')) === names[id].slice(3), `${id}: its row in the bench is lit`);
  ok(flat((await text('.spec h2')).toLowerCase()).startsWith(names[id].toLowerCase()), `${id}: its notes are under the window`);
  ok((await count('.spec .frow')) === 10, `${id}: ten lines of notes`);
  const box = await page.locator('#win').boundingBox();
  ok(id === 'pocket' ? Math.round(box.width) === 620 && Math.round(box.height) === 820 : Math.round(box.width) === 1200 && Math.round(box.height) === 720, `${id}: the window is drawn at its own size`);
  ok((await count('#win .rail .rb')) >= 11 && (await count('#win .tabs .tab')) >= 1, `${id}: a rail and a tab row`);
  const drawn = [(await sees('#win .rail .rb[title^="Files"]')) ? 'R' : '', (await sees('#win [data-place="drawer"]')) ? 'D' : '', id === 'go' ? '' : 'P', (await sees('#win [data-place="side"]')) ? 'S' : '', (await sees('#win [data-place="foot"]')) ? 'F' : ''].join('');
  ok(drawn === takes[id], `${id}: draws the places it says it takes (${takes[id] || 'none'}), drew ${drawn || 'none'}`);
  ok((await state()).cur === NOTE, `${id}: the cursor came with it`);
  const curNames = await texts('#win .cur .nm');
  ok(id === 'atlas' ? curNames.join('|') === 'Documents' : curNames.includes(NOTE), `${id}: and the drawing marks it`);
  await picture(names[id].slice(0, 2) + '-' + id);
}

// 3. 01 Finder: columns, the column after a file, the sidebar
await show('finder');
ok((await texts('#win .drawer .r .nm')).join('|') === 'Notes|marxy|Home|Local Disk (C:)|Data (D:)|USB (E:)|Z:', 'finder: the drawer lists the places, then Home and the drives by letter');
ok((await texts('#win .cols .c .cc')).join('|') === 'NOTES|2026|' + NOTE.toUpperCase(), 'finder: two columns, then the file\u2019s own');
ok((await text('#win .gap-say')) === '\u2039 5', 'finder: a strip counts the five columns scrolled away');
ok(await sees('#win [data-col="about"] .peekbox .doc'), 'finder: the last column shows the file\u2019s first screen');
const about = await text('#win [data-col="about"] .facts');
ok(/Kind Markdown/.test(about) && /Size 7\.4 KB/.test(about) && /Changed 1 Dec 2026, 09:12/.test(about) && /Place Notes/.test(about), 'finder: and its facts under it');
await press('ArrowDown');
ok((await state()).cur === '2026-12-04 reading list.md' && (await text('#win .c.act .r.cur .nm')) === '2026-12-04 reading list.md', 'finder: \u2193 moves along the folder');
await press('ArrowLeft');
s = await state();
ok(s.path.endsWith('Documents/Notes') && s.cur === '2026', 'finder: \u2190 steps out, the cursor on the folder left');
ok((await texts('#win .cols .c .cc')).slice(-1)[0] === '2026' && !(await has('#win [data-col="about"]')), 'finder: a folder under the cursor lists in the next column, with no preview');
await page.locator('#win .cols .c').last().locator('.r', { hasText: 'tide-table.pdf' }).click();
s = await state();
ok(s.path.endsWith('Notes/2026') && s.cur === 'tide-table.pdf', 'finder: a click in the next column goes there');
ok(await sees('#win [data-col="about"] .paper'), 'finder: a PDF previews as paper');
await press('End');
ok((await state()).cur === 'walk-route.json' && (await sees('#win [data-col="about"] .src')), 'finder: End goes to the last entry; data previews as source');
await page.locator('#win .drawer [data-act="home"]').click();
s = await state();
ok(s.path === HOME.join('/') && s.cur === 'Desktop', 'finder: Home goes to the home folder');
await page.locator('#win .crumbs button', { hasText: 'Local Disk (C:)' }).click();
s = await state();
ok(s.path === 'C:' && s.cur === 'Users', 'finder: a crumb goes to its folder, the cursor on the way back down');
await press('ArrowLeft');
ok((await state()).path === '' && (await texts('#win .cols .c.act .r .nm')).join('|') === 'Home|Local Disk (C:)|Data (D:)|USB (E:)|Z:', 'finder: above the drives is This computer');
ok((await count('#win .cols .c.act .meter')) === 3, 'finder: a drive that has a size shows how full it is');
await start();

// 4. 02 Glance beside, 03 Inspector, 04 Fed kits, 05 Spines
await show('glance');
ok((await text('#win [data-place="side"] .head')).startsWith('GLANCE ' + NOTE) && (await sees('#win [data-place="side"] .doc h1')), 'glance: the Side reads the file under the cursor');
ok((await text('#win [data-place="foot"] .factline')).startsWith(NOTE + ' \u00b7 Markdown \u00b7 7.4 KB'), 'glance: its facts are one line in the Foot');
ok((await count('#win .cols .c')) === 3 && (await texts('#win .tabs .tab')).join('|') === '2026|' + NOTE, 'glance: three columns, and a glance tab');
await press('ArrowDown', 'ArrowDown');
ok((await text('#win [data-place="side"] .head')).startsWith('GLANCE harbour-map.png') && (await sees('#win [data-place="side"] svg.pic')), 'glance: it follows the cursor, to a picture');
await press(' ');
ok(!(await has('#win [data-place="side"]')) && (await count('#win .cols .c')) === 5, 'glance: Space gives the Side back, and the columns take the room');
await start();
await show('inspector');
ok((await width('#win [data-place="side"]')) === 300 && (await count('#win .cols .c')) === 4, 'inspector: a 300 px panel in the Side leaves four columns');
ok((await sees('#win [data-place="side"] .peekbox')) && /Kind Markdown/.test(await text('#win [data-place="side"] .facts')), 'inspector: the panel holds a peek, then the facts');
await show('fed');
ok((await text('#win .drawer .phead b')) === 'Metadata' && (await count('#win .rail .rb.on')) === 1 && (await sees('#win .rail .rb.on[title="Metadata"]')), 'fed: the Drawer is the Metadata kit, lit in the rail');
ok(/Words 1,220/.test(await text('#win .drawer .pbody')), 'fed: with the glance open, Metadata says what reading the file tells');
ok((await width('#win [data-place="page"]')) === 440, 'fed: three panes leave the columns 440 px');
await press(' ');
ok(!(await has('#win [data-place="side"]')) && /by its name/.test(await text('#win .drawer .pbody')), 'fed: with it closed, only what the listing knows');
await start();
await show('spines');
ok((await count('#win .spine')) === 5 && (await count('#win .cols .c')) === 3, 'spines: five folders folded, two columns and the file');
ok((await width('#win [data-col="about"]')) >= 540, 'spines: the file\u2019s column is wide enough to read in');
ok((await texts('#win .spine span')).join('|') === 'This computer|Local Disk (C:)|Users|reader|Documents', 'spines: each spine carries its folder\u2019s name');
await page.locator('#win .spine', { hasText: 'reader' }).click();
s = await state();
ok(s.path === HOME.join('/') && s.cur === 'Documents', 'spines: a click on a spine steps back to it');
ok((await count('#win .spine')) === 0 && (await count('#win .cols .c')) === 5, 'spines: with room, nothing is folded');
await start();

// 5. 06 Pocket
await show('pocket');
ok((await count('#win .cols')) === 0 && (await count('#win .r.big')) === 7, 'pocket: one column of tall rows');
ok((await text('#win .r.big.cur .mt')) === 'Markdown \u00b7 7.4 KB \u00b7 1 Dec', 'pocket: each row\u2019s second line is its facts');
ok((await sees('#win .sheetup .doc')) && (await texts('#win .sheetup .verbs button')).join('|') === 'Open|Beside|Copy path', 'pocket: a sheet rises with the file and three verbs');
await press(' ');
ok(!(await has('#win .sheetup')), 'pocket: Space lowers the sheet');
await press('ArrowLeft');
ok((await state()).path.endsWith('Documents/Notes') && (await text('#win .head .crumbs')) === 'Notes', 'pocket: \u2190 comes out to the folder above');
await page.locator('#win .r.big', { hasText: 'book' }).click();
ok((await state()).path.endsWith('Notes/book') && (await count('#win .r.big')) === 5, 'pocket: a tap on a folder goes in');
ok((await texts('#win .r.big .nm')).join('|') === 'chapter 1.md|chapter 2.md|chapter 10.md|chapter 11.md|outline.md', 'pocket: names sort as a reader counts, 2 before 10');
await start();

// 6. 07 Ladder, 08 Outline, 09 Contents page
await show('ladder');
ok((await width('#win .drawer')) === 340 && (await count('#win .drawer .rung')) === 7, 'ladder: the path is seven rungs in a 340 px panel');
ok((await text('#win .drawer .rung.here')) === '2026 7 entries' && (await count('#win .drawer .r.two')) === 7, 'ladder: this folder\u2019s rows under them');
ok((await sees('#win [data-place="page"] .doc h1')) && (await text('#win [data-place="page"] .head .lbl')) === 'GLANCE', 'ladder: the Page reads the file under the cursor');
await page.locator('#win .drawer .rung', { hasText: 'Documents' }).click();
s = await state();
ok(s.path.endsWith('reader/Documents') && s.cur === 'Notes', 'ladder: a click on a rung climbs to it');
await start();
await show('outline');
ok((await texts('#win .thead span')).join('|') === 'NAME|KIND|SIZE|CHANGED', 'outline: facts in columns of their own');
const tree = await texts('#win .trow .nm');
ok(tree[0] === 'Notes' && tree[1] === '2026' && tree.includes('projects') && tree.includes('lease.pdf'), 'outline: one tree, open down to the cursor');
ok((await sees('#win .unfold .doc')) && (await text('#win .trow.cur .sz')) === '7.4 KB', 'outline: the file under the cursor unfolds in place');
await press(' ');
ok(!(await has('#win .unfold')), 'outline: Space folds it back');
await page.locator('#win .trow', { hasText: 'projects' }).click();
const before = (await texts('#win .trow .nm')).length;
await page.locator('#win .trow', { hasText: 'projects' }).click();
ok((await texts('#win .trow .nm')).length === before + 2 && (await state()).cur === 'projects', 'outline: a second click opens a folder without going in');
await start();
await show('contents');
ok((await text('#win .toc h1')) === '2026' && (await text('#win .toc .sum')) === '7 entries \u00b7 2.0 MB \u00b7 last changed 4 Dec', 'contents: a folder set as a page, with a line of sums');
ok((await texts('#win .toc h2')).join('|') === 'PROSE 3|DATA 2|PICTURES 1|PRINT 1', 'contents: its entries grouped by kind');
ok((await text('#win .drawer .phead b')) === 'Outline' && !(await has('#win .rail .rb[title^="Files"]')), 'contents: the Outline kit works on it, and no kit is added');
ok((await text('#win [data-place="side"] .head')).startsWith('GLANCE ' + NOTE), 'contents: Space reads a file beside, as for any link');
await jump([...HOME, 'Documents', 'Notes'], 'ideas.md');
await page.locator('#win .tl', { hasText: 'book' }).click();
ok((await text('#win .toc h1')) === 'book', 'contents: a folder\u2019s line turns to its page');
await start();

// 7. 10 Filmstrip, 11 Commander, 12 Go line
await show('filmstrip');
ok((await count('#win .strip .sc')) === 8 && (await text('#win .strip .sc.up')) === 'Notes', 'filmstrip: the folder is a strip in the Foot, with the way up');
ok((await sees('#win [data-place="page"] .doc h1')) && (await count('#win .strip .mini')) === 7, 'filmstrip: the file is the page; each cell is its page in small');
await press('ArrowRight');
ok((await state()).cur === '2026-12-04 reading list.md' && (await text('#win [data-place="page"] .doc h1')) === 'Reading list', 'filmstrip: \u2192 leafs to the next file');
await press('ArrowUp');
ok((await state()).path.endsWith('Documents/Notes') && (await state()).cur === '2026', 'filmstrip: \u2191 steps out to the folder above');
await press('ArrowDown');
ok((await state()).path.endsWith('Notes/2026'), 'filmstrip: \u2193 goes into a folder');
await start();
await show('commander');
ok((await text('#win [data-place="side"] .crumbs')) === 'This computer \u203a USB (E:) \u203a backup \u203a Notes \u203a 2026', 'commander: the other side is the same folder in a backup');
ok((await texts('#win [data-place="page"] .mark')).join('') === '=\u2260++=+=', 'commander: marks say the same, differs, only here');
ok((await text('#win [data-place="page"] .stat')) === '7 entries 3 only here 1 differ 3 the same', 'commander: a count under each list');
ok((await text('#win .fkeys s')).includes('not Marxy\u2019s'), 'commander: copy and move are struck out');
await press(' ');
ok((await text('#win [data-place="side"] .head')).startsWith('QUICK VIEW ' + NOTE), 'commander: Space turns the other side into a quick view');
await start();
await show('go');
ok((await sees('#win .line')) && (await sees('#win .centre.dimmed')), 'go: the Line lies over a dimmed window');
ok((await text('#win .line .in .p')) === 'C:\\Users\\reader\\Documents\\Notes\\2026\\', 'go: it holds the path so far');
ok((await count('#win .line .ls .r')) === 7 && (await sees('#win .line .pk .doc')), 'go: this folder\u2019s rows, and a peek at the one under the cursor');
await press('Tab');
ok(!(await has('#win .line .pk .doc')) && /Size 7\.4 KB/.test(await text('#win .line .pk')) && /Tab reads its first lines/.test(await text('#win .line .pk')), 'go: Tab on a file closes the peek, and what the listing knows stays');
await press('ArrowDown');
ok((await state()).cur === '2026-12-04 reading list.md' && !(await has('#win .line .pk .doc')), 'go: closed, the cursor reads nothing');
await press('Tab');
ok((await text('#win .line .pk .doc h1')) === 'Reading list', 'go: Tab again reads the file under the cursor');
await press('ArrowUp');
ok((await text('#win .line .pk .doc h1')) === 'On margins', 'go: and the peek then follows the cursor');
await press('ArrowLeft');
await press('ArrowDown');
ok((await state()).cur === 'book' && (await texts('#win .line .pk .lst .r .nm')).includes('chapter 1.md'), 'go: \u2190 comes up, \u2193 chooses; a folder under the cursor lists');
await press('Tab');
ok((await state()).path.endsWith('Notes/book') && (await text('#win .line .in .p')).endsWith('\\Notes\\book\\'), 'go: Tab goes into a folder, and the path follows');
await start();

// 8. 13 Atlas
await show('atlas');
ok((await count('#win .atlas svg rect[data-act="go"]')) > 30, 'atlas: the home folder as boxes');
ok((await text('#win .drawer .phead')).startsWith('Weigh reader \u00b7 12 GB'), 'atlas: weighed from home');
ok((await texts('#win .drawer .wrow .nm')).slice(0, 4).join('|') === 'AppData|Documents|Videos|.cache', 'atlas: its entries ranked, hidden ones too');
ok(/You are in here: 2026 is 2\.0 MB, too small to draw/.test(await drawnText('#win .atlas svg')), 'atlas: the marker says when the cursor\u2019s folder is too small to draw');
ok(/build and tool folders 2\.8 GB/.test(await text('#win .drawer .pbody')) && /23% of reader/.test(await text('#win .drawer .pbody')), 'atlas: and how much search leaves out');
ok((await count('#win .atlas svg rect[fill="url(#hatch)"]')) >= 3, 'atlas: folders search leaves out are hatched');
await press('w');
ok((await text('#win .crumbs')).endsWith('Notes \u203a 2026') && !/too small/.test(await drawnText('#win .atlas svg')), 'atlas: w weighs the folder the cursor is in');
ok((await page.locator('#win .atlas svg rect[data-act="go"]').count()) === 7, 'atlas: seven boxes for its seven files');
await page.locator('#win .atlas svg rect[data-c="harbour-map.png"]').click();
ok((await state()).cur === 'harbour-map.png', 'atlas: a click on a box puts the cursor there');
await start();

// 9. 14 Fleet, 15 Light table
await show('fleet');
ok((await texts('#win .cols .c').then((c) => c.length)) === 3 && (await texts('#win .cols .c .cc'))[0] === 'DEVICES', 'fleet: the first column is devices');
ok((await texts('#win .cols .c:first-child .r .nm')).join('|') === 'desk|laptop|handheld|old laptop', 'fleet: three awake, one asleep');
await page.locator('#win .cols .c:first-child .r', { hasText: 'laptop' }).first().click();
s = await state();
ok(s.dev === 'mac' && s.cur === NOTE && (await text('#win [data-place="page"] .crumbs')).includes('Macintosh HD'), 'fleet: a click reads that device\u2019s tree');
ok((await text('#win [data-place="page"] .away')) === 'read from laptop', 'fleet: and says it is read from away');
await device('win');
await show('light-table');
ok((await count('#win .tile')) === 7 && (await count('#win .tile .mini')) === 7, 'light table: each file is its own page in small');
await press('ArrowRight');
ok((await state()).cur === '2026-12-04 reading list.md', 'light table: \u2192 moves across');
await press('ArrowDown');
ok((await state()).cur === 'walk-route.json', 'light table: \u2193 moves down a row of four');
await jump([...HOME, 'Documents', 'Notes'], '2026');
ok((await sees('#win .tile.cur .mini.folder')), 'light table: a folder is a stack');
await press('Enter');
ok((await state()).path.endsWith('Notes/2026'), 'light table: Enter opens it');
await start();

// 10. every device reads its own tree
await show('finder');
await device('mac');
s = await state();
ok(s.dev === 'mac' && s.cur === NOTE && (await text('#where')) === '/Users/reader/Documents/Notes/2026/' + NOTE, 'macOS: the same note, at a path with forward slashes');
ok((await texts('#win .drawer .r .nm')).slice(2).join('|') === 'Home|Macintosh HD|Backup|office', 'macOS: volumes by name, not by letter');
await jump(['Macintosh HD', 'Applications'], 'Marxy.app');
ok((await texts('#win .cols .c .cc')).slice(-1)[0] === 'MARXY.APP' && (await texts('#win .cols .c:last-child .r .nm')).join('|') === 'Contents', 'macOS: an app is a folder you can look into');
await press('.');
await jump(['Macintosh HD', 'Users', 'reader', 'Library'], 'Mail');
ok(/No access/.test(await text('#win .cols .c:last-child')) && /Full Disk Access/.test(await text('#win .cols .c:last-child')), 'macOS: a folder kept private says why, and what opens it');
await jump(['Macintosh HD'], 'etc');
ok((await sees('#win .c.act .r.cur .ln')) && (await texts('#win .cols .c:last-child .r .nm')).join('|') === 'hosts|zshrc', 'macOS: /etc shows as the link it is, and leads where it leads');
await press('.');
await device('linux');
s = await state();
ok(s.dev === 'linux' && (await text('#where')) === '/home/reader/Documents/Notes/2026/' + NOTE, 'Linux: the same note under /home');
await jump([], 'Root');
ok((await texts('#win .cols .c.act .r .nm')).join('|') === 'Home|Home|Root|SD card', 'Linux: Home, the system and the card are volumes');
await show('inspector');
ok(/Note the system, read-only/.test(await text('#win [data-place="side"] .facts')) && /Mounted \//.test(await text('#win [data-place="side"] .facts')), 'Linux: the system volume says it is read-only');
await jump(['SD card'], 'DCIM');
ok((await text('#where')) === '/run/media/reader/SDCARD/DCIM', 'Linux: the card is where it is mounted');
await device('win');
await show('finder');
await jump([...HOME, 'OneDrive'], 'shared notes.md');
ok(/Not on this disk/.test(await text('#win [data-col="about"]')) && (await sees('#win .c.act .r.cur .ln')), 'Windows: a file kept in the cloud is marked, and the cursor never fetches it');
ok(/Kept online only, in OneDrive/.test(await text('#win [data-col="about"] .facts')), 'Windows: its facts say where it is kept');
await jump(['D:', 'data'], 'readings');
ok(/100,000 entries, drawn a screen at a time/.test(await text('#win .cols .c:last-child')), 'Windows: a folder of 100,000 entries is drawn a screen at a time');
await jump(['C:'], 'Program Files');
ok(!(await texts('#win .c.act .r .nm')).includes('Documents and Settings'), 'Windows: hidden names stay hidden');
await press('.');
ok((await texts('#win .c.act .r .nm')).includes('Documents and Settings') && (await sees('#win .c.act .r.dim')), 'Windows: . shows them, dimmed');
await jump(['C:'], 'Documents and Settings');
ok((await texts('#win .cols .c:last-child .r .nm')).includes('reader'), 'Windows: a junction leads to the folder it names');
await jump(['C:'], 'System Volume Information');
ok(/No access/.test(await text('#win .cols .c:last-child')), 'Windows: a folder the system keeps says so');
await start();

// 11. compare
await show('compare');
ok((await count('table.cmp tbody tr[data-id]')) === 15 && (await count('table.cmp tr.grp')) === 3, 'compare: fifteen rows in three groups');
ok((await count('table.cmp thead th')) === 13 && (await count('table.cmp td.dots')) === 60, 'compare: thirteen columns, four of them dots');
ok((await texts('table.cmp td.q')).filter((t) => t === 'Nothing').length === 6 && (await texts('table.cmp td.q')).filter((t) => t === 'None').length === 2, 'compare: six read nothing unasked, two cross no fence');
await page.locator('table.cmp td.nm button', { hasText: 'Ladder' }).click();
await page.waitForFunction(() => S.view === 'ladder');
ok((await state()).view === 'ladder', 'compare: a name goes to its drawing');
await press(']');
await page.waitForFunction(() => S.view === 'outline');
await press('[', '[');
await page.waitForFunction(() => S.view === 'pocket');
ok((await state()).view === 'pocket', 'the bracket keys step through the drawings');

// 12. mix
await show('mix');
ok(/This is the First cut\./.test(await text('#mixsay')), 'mix: it starts on the first cut');
const set = async (k, v) => { await page.locator(`.mixbar [data-k="${k}"][data-v="${v}"]`).click(); };
ok(await page.locator('.mixbar [data-k="facts"][data-v="panel"]').isDisabled(), 'mix: with a page in the Side, a panel there is refused: the Side holds one thing');
await set('fold', 'scroll'); await set('preview', 'col'); await set('facts', 'col'); await set('drawer', 'files');
ok(/This is 01 Finder, faithful\./.test(await text('#mixsay')) && (await text('#win .drawer .phead b')) === 'Files', 'mix: four switches make Finder');
ok(await page.locator('.mixbar [data-k="facts"][data-v="drawer"]').isDisabled(), 'mix: with places in the Drawer, Metadata there is refused: the Drawer holds one panel');
await set('drawer', ''); await set('preview', 'none');
ok(/8 December/.test(await text('#mixsay')) && (await text('#win [data-col="about"] .cc')) === 'ABOUT', 'mix: no preview and facts in the last column is the earlier design');
await set('preview', 'side'); await set('facts', 'foot');
ok(/This is 02 Glance beside\./.test(await text('#mixsay')), 'mix: and so on for Glance beside');
await set('preview', 'panel'); await set('facts', 'panel');
ok(/This is 03 Inspector\./.test(await text('#mixsay')) && (await page.locator('.mixbar [data-k="preview"][data-v="side"]').isDisabled()), 'mix: Inspector; and now a page in the Side is the one refused');
await set('facts', 'drawer'); await set('preview', 'side');
ok(/This is 04 Fed kits\./.test(await text('#mixsay')), 'mix: Fed kits');
await set('fold', 'fold'); await set('preview', 'col'); await set('facts', 'col');
ok(/This is 05 Spines\./.test(await text('#mixsay')), 'mix: Spines');
let combos = 0;
for (const fold of ['scroll', 'fold']) for (const preview of ['none', 'col', 'side', 'panel']) for (const facts of ['col', 'head', 'foot', 'row', 'drawer', 'panel']) for (const drawer of ['', 'files']) {
  const drew = await page.evaluate(([m]) => {
    Object.assign(S.mix, { drawer: '', facts: 'col', preview: 'none' });
    if (mixBlocked('preview', m.preview)) return null;
    S.mix.preview = m.preview;
    for (const k of ['fold', 'facts', 'drawer']) { if (mixBlocked(k, m[k])) return null; S.mix[k] = m[k]; }
    render();
    const w = document.querySelector('#win');
    return { cols: w.querySelectorAll('.cols .c').length, side: !!w.querySelector('[data-place="side"]'), wide: Math.round(w.querySelector('.body').scrollWidth) };
  }, [{ fold, preview, facts, drawer }]);
  if (!drew) continue;
  combos += 1;
  if (drew.cols < 1 || drew.wide > 1200 || drew.side !== (preview === 'side' || preview === 'panel' || facts === 'panel')) { ok(false, `mix: ${fold}/${preview}/${facts}/${drawer || 'closed'} draws ${JSON.stringify(drew)}`); }
}
ok(combos === 84, `mix: every allowed setting draws a window that fits (${combos} of 96; the rest are refused)`);
await page.evaluate(() => { Object.assign(S.mix, { fold: 'fold', preview: 'side', facts: 'head', drawer: '' }); render(); });

// 13. first cut
await show('first-cut');
ok((await count('#win .spine')) === 5 && (await count('#win .cols .c')) === 2 && (await sees('#win [data-place="side"] .doc')), 'first cut: spines, two columns, the file beside');
ok((await text('#win [data-place="side"] .head')) === 'GLANCE ' + NOTE + ' Markdown \u00b7 7.4 KB \u00b7 changed 1 Dec', 'first cut: with the glance open, the facts are one line in its head');
ok(!(await has('#win .rail .rb[title^="Files"]')) && !(await has('#win [data-place="drawer"]')), 'first cut: no new rail button, the Drawer free');
await picture('first-cut');
await press(' ');
ok(!(await has('#win [data-place="side"]')) && (await text('#win [data-col="about"] .cc')) === 'ABOUT' && /Size 7\.4 KB/.test(await text('#win [data-col="about"]')), 'first cut: with it closed, the column after the file says what the listing knows');
ok((await count('#win .spine')) === 3 && (await count('#win .cols .c')) === 5, 'first cut: and four columns show, three folders folded');
await picture('first-cut-closed');
await press(' ');
ok(await sees('#win [data-place="side"]'), 'first cut: Space opens the glance again');
await press('Escape');
ok(!(await has('#win [data-place="side"]')), 'first cut: Esc gives the Side back');
await press('Escape');
ok(!(await has('#win [data-place="side"]')), 'first cut: and a second Esc opens nothing');
await press(' ');
await page.locator('.mixbar [data-act="width"][data-w="900"]').click();
ok((await width('#win')) === 900 && (await count('#win .spine')) === 6 && (await count('#win .cols .c')) === 1 && (await width('#win [data-place="side"]')) >= 440, 'first cut at 900 px: one more folder folds, and the glance keeps its measure');
await picture('first-cut-900');
await page.locator('.mixbar [data-act="width"][data-w="600"]').click();
ok((await width('#win')) === 620 && (await count('#win .r.big')) === 7 && (await sees('#win .sheetup')), 'first cut at 600 px: one column and a sheet');
await page.locator('.mixbar [data-act="width"][data-w="1200"]').click();
ok((await count('.dec')) === 11 && (await count('.dec .opt.on')) === 11 && (await count('.dec .opt .rec')) === 11, 'first cut: eleven decisions, each starting on its answer');
ok((await texts('.dec .opt.on')).every((t) => t.endsWith('first cut')), 'first cut: and each answer marked as the first cut\u2019s');
ok((await texts('.dec[data-dec="read"] .opt')).join('|') === 'On Space; then it follows the cursor first cut|On each Space only, as the 8 December design|Whenever the cursor rests', 'first cut: when a file is read has three answers, the earlier design\u2019s among them');
const picks0 = await text('#picks');
ok(picks0.startsWith('Marxy explorer: my picks Keep: none marked 1. One kit or two: Places grows this page'), 'first cut: the picks are set out as text to copy');
await page.locator('.dec[data-dec="kit"] .opt', { hasText: 'A new Files kit' }).click();
ok(/One kit or two: A new Files kit, with a rail button \(not the first cut\u2019s answer\)/.test(await text('#picks')), 'first cut: a changed decision shows in them');
await show('spines');
await press('k');
ok((await state()).keep.join() === 'spines' && (await sees('#bench .brow.on .kp')) && (await text('.spec .keep')).startsWith('Kept'), 'k keeps a concept, and the bench marks it');
await show('first-cut');
ok(/Keep: 05 Spines/.test(await text('#picks')), 'first cut: a kept concept shows in the picks');
await page.locator('.dec[data-dec="kit"] .opt', { hasText: 'Places grows' }).click();
await show('spines');
await press('k');
ok((await state()).keep.length === 0, 'k again lets it go');

// 14. the looks, a narrow screen
await show('glance');
await page.locator('#bench [data-act="look"][data-l="day"]').click();
ok(await page.evaluate(() => document.documentElement.dataset.look === 'day' && getComputedStyle(document.querySelector('#win')).backgroundColor === 'rgb(243, 244, 246)'), 'the day look turns the window light');
await page.locator('#bench [data-act="look"][data-l="night"]').click();
ok(await page.evaluate(() => getComputedStyle(document.querySelector('#win')).backgroundColor === 'rgb(17, 19, 27)'), 'and night turns it back');
await page.setViewportSize({ width: 800, height: 900 });
await page.waitForFunction(() => document.querySelector('#wrap').style.transform.startsWith('scale('));
const small = await page.evaluate(() => ({ w: Math.round(document.querySelector('#win').getBoundingClientRect().width), room: document.querySelector('#stage').clientWidth, over: document.documentElement.scrollWidth > document.documentElement.clientWidth }));
ok(small.w <= small.room && small.w > 600 && !small.over, 'on a narrow screen the window is scaled to fit, and nothing runs off the side');
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForFunction(() => getComputedStyle(document.querySelector('#topbar')).display === 'flex');
ok(!(await page.locator('#bench').isVisible()) && (await text('#topbar .cur')) === '02 Glance beside', 'on a phone the list folds to a bar that names the drawing');
await page.locator('#topbar [data-act="space"]').click();
ok(!(await has('#win [data-place="side"]')), 'its Space button does what the key does');
await page.locator('#topbar [data-act="space"]').click();
await page.locator('#topbar [data-by="1"]').click();
ok((await state()).view === 'inspector', 'its arrows step through the drawings');
await page.locator('#topbar .cur').click();
ok(await page.locator('#bench').isVisible(), 'its name opens the list');
await page.locator('#bench .brow', { hasText: 'Spines' }).click();
ok((await state()).view === 'spines' && !(await page.locator('#bench').isVisible()), 'and choosing from the list closes it');
const phone = await page.evaluate(() => ({ w: Math.round(document.querySelector('#win').getBoundingClientRect().width), over: document.documentElement.scrollWidth > document.documentElement.clientWidth }));
ok(phone.w <= 390 && phone.w > 300 && !phone.over, 'the window is scaled to the phone, and nothing runs off the side');
await page.setViewportSize({ width: 1560, height: 1000 });
ok(await page.locator('#bench').isVisible() && !(await page.locator('#topbar').isVisible()), 'on a wide screen the list is back and the bar is gone');

// 15. the page keeps to itself
ok(requests.every((u) => u.startsWith('file:')), 'nothing is asked of the network: ' + requests.filter((u) => !u.startsWith('file:')).join(' '));
ok(errors.length === 0, 'no errors: ' + errors.join(' | '));

await browser.close();
console.log(`${n - failed} of ${n} checks pass`);
process.exit(failed ? 1 : 0);
