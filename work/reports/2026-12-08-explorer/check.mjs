// Clicks through prototype.html and checks what its window then says. Run from the repository's root:
//   node work/reports/2026-12-08-explorer/check.mjs [--pictures] [--window] [--scale <n>] [--browser msedge|chrome|chromium]
//   --pictures      also write columns.png, beside.png, hidden.png and mac.png beside this file
//   --window        the pictures show the drawn window only, without the column of controls
//   --scale <n>     device pixels per CSS pixel in the pictures (default 1)
//   --browser <b>   msedge (default, as the shots tool), chrome or chromium
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// Playwright is the desktop app's dependency, so it is found from there.
const { chromium } = createRequire(path.join(here, '../../../apps/desktop/package.json'))('playwright');

const o = { pictures: false, window: false, scale: 1, browser: 'msedge' };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--pictures') o.pictures = true;
  else if (argv[i] === '--window') o.window = true;
  else if (argv[i] === '--scale') o.scale = Number(argv[++i]);
  else if (argv[i] === '--browser') o.browser = argv[++i];
  else throw new Error(`unknown option ${argv[i]}`);
}

const browser = await chromium.launch({ ...(o.browser === 'chromium' ? {} : { channel: o.browser }), headless: true });
const page = await browser.newPage({ viewport: { width: 1560, height: 800 }, deviceScaleFactor: o.scale });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
const requests = [];
page.on('request', (r) => requests.push(r.url()));
const self = pathToFileURL(path.join(here, 'prototype.html')).href;
await page.goto(self);

let failed = 0;
let n = 0;
const ok = (cond, what) => { n += 1; if (!cond) { failed += 1; console.log('FAIL ' + what); } };
const text = async (sel) => ((await page.locator(sel).count()) ? page.locator(sel).first().innerText() : '');
const has = async (sel) => (await page.locator(sel).count()) > 0;
const picture = async (name) => {
  if (!o.pictures) return;
  const file = path.join(here, name + '.png');
  if (o.window) await page.locator('#win').screenshot({ path: file });
  else await page.screenshot({ path: file });
};
const scene = async (id) => { await page.locator(`#bench [data-sc="${id}"]`).click(); };
// A printable key is typed, so that + and ~ reach the page as themselves.
const press = async (...keys) => { for (const k of keys) { if (k.length === 1) await page.keyboard.type(k); else await page.keyboard.press(k); } };
// The names in a column, top to bottom, as drawn.
const rows = (col) => page.locator(`#lb${col} .r`).evaluateAll((els) => els.sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top)).map((e) => e.innerText.trim()));
const cur = () => text('#win .r.cur .nm');
const crumbs = () => text('#win .crumbs');
const facts = async () => (await text('#win .c.facts')).replace(/\s+/g, ' ');
const note = () => text('#win .note');
const active = () => page.evaluate(() => document.querySelectorAll('#cols .c .r.cur').length ? +document.querySelector('#cols .r.cur').dataset.col : -1);
const goTo = async (p) => { await press('/'); await page.keyboard.type(p); await press('Enter'); };
const tabs = () => page.locator('#win .tab').evaluateAll((els) => els.map((e) => ({ t: e.innerText, glance: e.classList.contains('glance') })));
const sideHead = () => text('#win .pane.side .head');

// 1. the window at start: This computer, Places in the drawer
ok((await rows(0)).join('|') === 'Home|Local Disk (C:)|Data (D:)|USB (E:)|Z:', 'column 0 is This computer: Home, then the drives by letter');
ok((await page.locator('#win .rail .rb[aria-pressed="true"]').count()) === 1, 'the rail lights Places');
ok((await text('#win .drawer .phead b')) === 'Places' && (await page.locator('#win .drawer .phead .hb').count()) === 2, 'the drawer is Places, with two head buttons');
ok(await has('#win .drawer .hb[aria-label="This computer"]'), 'one of them is This computer');
const drawerText = await text('#win .drawer .pbody');
ok(/Notes/.test(drawerText) && /marxy/.test(drawerText) && /inbox\.md/.test(drawerText), 'the drawer lists pinned files and the places Notes and marxy');
ok((await crumbs()).startsWith('This computer'), 'the crumbs start at This computer');
ok((await page.locator('#win .head').count()) === 1 && !(await has('#win .bar')), 'one head row, no toolbar');
ok((await page.locator('#win [role="listbox"]').count()) >= 2, 'columns are listboxes');
ok((await rows(1)).includes('Documents'), 'Home under the cursor lists the home folder in the next column at once');
ok(await page.evaluate(() => document.activeElement && document.activeElement.id === 'lb0'), 'the cursor\'s column has the focus');
const w0 = await page.locator('#cols .c').first().evaluate((e) => e.getBoundingClientRect().width);
ok(Math.round(w0) === 240, 'a column is 240 px wide');

// 2. Home draws its real path; Back is for jumps
await press('ArrowRight');
ok((await crumbs()).replace(/\s+/g, ' ').includes('Local Disk (C:) › Users › reader'), '→ on Home draws C: › Users › reader');
ok((await cur()) === 'Desktop', 'and the cursor is on its first entry');
await press('ArrowDown', 'ArrowDown');
ok((await cur()) === 'Downloads', '↓ moves in the column');
await press('Alt+ArrowLeft');
ok((await cur()) === 'Home' && (await active()) === 0, 'Back returns to the jump before, not each step');
await press('Alt+ArrowRight');
ok((await crumbs()).includes('reader'), 'Forward goes again');

// 3. down to a note: order, facts, sideways scroll
await press('Home', 'ArrowDown');
ok((await cur()) === 'Documents', 'Home goes to the first entry');
await press('ArrowRight');
ok((await rows(4)).slice(0, 2).join('|') === 'Notes|projects', 'folders first');
await press('ArrowRight');
const notes = await rows(5);
ok(notes.indexOf('2026') === 0 && notes.indexOf('book') < notes.indexOf('ideas.md'), 'in Notes, folders before files');
ok(!notes.includes('.notes-cache'), 'a dot folder is hidden');
await press('ArrowDown');
ok((await cur()) === 'book', 'the cursor on book');
ok((await rows(6)).filter((r) => r.startsWith('chapter')).join('|') === 'chapter 1.md|chapter 2.md|chapter 10.md|chapter 11.md', 'numbers by value: chapter 2 before chapter 10');
await press('ArrowUp', 'ArrowRight', 'ArrowDown');
ok((await cur()) === '2026-12-01 on margins.md', 'a note deep in Documents');
const f1 = await facts();
ok(/kind\s+Markdown/.test(f1) && /place\s+Notes/.test(f1) && /size\s+7\.4 KB/.test(f1) && /search\s+reads it/.test(f1), 'its facts: kind, size, place, search');
ok(/changed/.test(f1) && /made/.test(f1), 'its facts: changed and made');
ok((await page.locator('#cols section.c').last().getAttribute('class')).includes('facts'), 'the facts are the last column');
const sideways = await page.evaluate(() => { const c = document.getElementById('cols'); const r = c.getBoundingClientRect(); const a = document.querySelector('#cols .r.cur').closest('.c').getBoundingClientRect(); const f = document.querySelector('#cols .c.facts').getBoundingClientRect(); return { x: c.scrollLeft, ok: a.left >= r.left - 1 && f.right <= r.right + 1 }; });
ok(sideways.x > 0 && sideways.ok, 'the page scrolls sideways to keep the cursor\'s column and the facts in view');
ok((await crumbs()).replace(/\s+/g, ' ').endsWith('Notes › 2026'), 'the crumbs end at the folder under the cursor');
ok((await page.locator('#win .tab').first().innerText()) === '2026', 'the page\'s tab names the folder');
await press('c');
ok((await note()) === 'Copied C:\\Users\\reader\\Documents\\Notes\\2026\\2026-12-01 on margins.md', 'c copies the path, in a one-line notice');
await press('f');
ok((await note()) === 'Search opens on Notes\\2026', 'f inside a place: Search opens on this folder');
await picture('columns');

// 4. resize, fit
const dv = page.locator('#cols .c[data-col="6"] .dv');
const before = await page.locator('#cols .c[data-col="6"]').evaluate((e) => e.getBoundingClientRect().width);
const box = await dv.boundingBox();
await page.mouse.move(box.x + 3, box.y + 100);
await page.mouse.down();
await page.mouse.move(box.x + 63, box.y + 100, { steps: 4 });
await page.mouse.up();
const after = await page.locator('#cols .c[data-col="6"]').evaluate((e) => e.getBoundingClientRect().width);
ok(after - before > 40, 'dragging a divider widens the column');
await page.locator('#cols .c[data-col="6"] .dv').dblclick();
const fitted = await page.locator('#cols .c[data-col="6"]').evaluate((e) => e.getBoundingClientRect().width);
ok(fitted !== after && fitted >= 140, 'a double click on the divider fits the longest name');

// 5. reading beside
await press(' ');
ok(await has('#win .pane.side'), 'Space splits the window');
let t = await tabs();
ok(t.some((x) => x.glance && x.t === '2026-12-01 on margins.md'), 'and reads the file in an italic glance tab');
ok((await text('#win .pane.side .page h1')) === 'On margins', 'the glance draws the note as prose');
await picture('beside');
await press('ArrowDown', ' ');
t = await tabs();
ok(t.filter((x) => x.glance).length === 1 && t.some((x) => x.glance && x.t === '2026-12-04 reading list.md'), 'the next Space on another file replaces the glance');
await press(' ');
ok(!(await has('#win .pane.side')), 'Space on the same file closes it');
await press('ArrowDown', ' ');
ok(await has('#win .pane.side .grid'), 'a CSV glances as a table');
await press('Enter');
t = await tabs();
ok(t.some((x) => !x.glance && x.t === 'tide-readings.csv') && (await has('#win .pane.side')), 'Enter keeps the glance');
await press('ArrowUp', '~');
ok((await sideHead()).includes('~'), '~ compares the file with the one beside');
ok(await has('#win .pane.side .src .add'), 'the comparison shows lines added and taken away');
await press('ArrowUp', 'ArrowUp', 'O');
t = await tabs();
ok(t.some((x) => !x.glance && x.t === '2026-11-28 harbour walk.md'), 'O opens it beside, kept');
await page.locator('#win .tabs [data-act="split"]').click();
ok(!(await has('#win .pane.side')), 'Split closes the side');

// 6. open in this pane
await page.locator('#win #lb6').focus();
await press('o');
ok((await page.locator('#win .tab.on').innerText()) === '2026-11-28 harbour walk.md' && (await has('#win .pane.main .col h1')), 'o opens the file in this pane, in a document tab');
await page.locator('#win .tab', { hasText: '2026' }).first().click();
ok(await has('#cols'), 'the page\'s tab brings the columns back');
await press('End', 'Enter');
ok((await page.locator('#win .tab.on').innerText()) === 'walk-route.json', 'Enter opens the file in this pane');
await page.locator('#win .tab').first().click();

// 7. clicks
await page.locator('#lb4 .r', { hasText: 'projects' }).click();
ok((await cur()) === 'projects' && (await rows(5)).includes('marxy'), 'a click on a folder chooses it and opens its column');
await page.locator('#lb5 .r', { hasText: 'marxy' }).click();
ok((await rows(6)).includes('node_modules'), 'a click in the next column goes on down');
const nm = await page.locator('#lb6 .r', { hasText: 'node_modules' }).getAttribute('class');
ok(nm.includes('dim'), 'node_modules is dim: search leaves it out');
ok(!(await rows(6)).includes('.git'), '.git is hidden');

// 8. places and +
await page.locator('#win .drawer .drow[data-act="place"]', { hasText: 'marxy' }).click();
ok((await crumbs()).replace(/\s+/g, ' ').endsWith('projects › marxy › apps') && (await cur()) === 'apps', 'a place in the drawer jumps the columns there');
await page.locator('#win .drawer .drow[data-act="place"]', { hasText: 'Notes' }).click();
await press('Alt+ArrowLeft');
ok((await crumbs()).includes('marxy'), 'and Back returns from it');
await press('ArrowDown');
ok((await cur()) === 'docs', 'the cursor on docs');
await press('+');
ok((await note()) === 'docs added to Places' && (await text('#win .drawer .pbody')).includes('docs'), '+ adds the folder to the drawer\'s places');
await press('+');
ok((await note()) === 'docs is a place already', '+ again says it is a place');

// 9. Go to
await press('/');
ok(await has('#win .head .goto'), '/ opens Go to in the head');
ok(!(await has('#win .crumbs')), 'in place of the crumbs');
await page.keyboard.type('node');
ok((await cur()) === 'node_modules', 'a name jumps to it in this column');
await press('Enter');
ok(!(await has('#win .goto')) && (await cur()) === 'node_modules', 'Enter closes Go to, the cursor stays');
await press('Control+Shift+G');
ok(await has('#win .head .goto'), 'Ctrl+Shift+G opens Go to too');
await page.keyboard.type('C:\\Us');
await press('Tab');
ok((await page.locator('#win .goto').inputValue()) === 'C:\\Users\\', 'Tab completes a path');
await press('Enter');
ok((await crumbs()).replace(/\s+/g, ' ').endsWith('Local Disk (C:) › Users › guest') && (await cur()) === 'guest', 'a path goes there');
await press('ArrowRight');
ok((await cur()) === 'guest', '→ into a folder with no access stays');
ok((await text('#cols section.c:last-of-type')).startsWith('No access') && (await text('#cols section.c:last-of-type')).includes("another account's home"), 'another account\'s home: No access, and why');
await goTo('~/Documents');
ok((await crumbs()).replace(/\s+/g, ' ').endsWith('reader › Documents › Notes'), 'Go to takes ~ for Home');
await press('Escape');

// 10. hidden names
await goTo('C:\\');
ok(!(await rows(1)).includes('ProgramData'), 'C: hides ProgramData');
await press('.');
const c1 = await rows(1);
ok(c1.includes('$Recycle.Bin') && c1.includes('ProgramData') && c1.includes('System Volume Information'), '. shows $Recycle.Bin, ProgramData and System Volume Information');
ok((await page.locator('#lb1 .r', { hasText: 'ProgramData' }).getAttribute('class')).includes('dim'), 'hidden names are dim');
ok((await page.locator('#win .head [data-act="hidden"]').getAttribute('aria-pressed')) === 'true', 'the head\'s hidden-names tool shows it');
ok(await has('#lb1 .r:has-text("Documents and Settings") .ln'), 'Documents and Settings is a link, with an arrow');
await page.locator('#lb1 .r', { hasText: 'System Volume Information' }).click();
ok((await text('#cols section.c:last-of-type')).startsWith('No access'), 'System Volume Information: No access');
await page.locator('#lb1 .r', { hasText: 'Documents and Settings' }).click();
ok((await facts()).includes('a junction') && (await facts()).includes('leads to C:\\Users'), 'a junction\'s facts say where it leads');
await page.locator('#lb1').focus();
await press('ArrowRight');
ok((await crumbs()).replace(/\s+/g, ' ').endsWith('Local Disk (C:) › Users'), 'going into it draws the columns along its real path');
await press('.');
await scene('hidden');
const home = await rows(3);
ok(home.includes('AppData') && home.includes('.cache') && home.includes('NTUSER.DAT'), '. in Home shows AppData and the dot names');
await picture('hidden');

// 11. links, pictures, big folders, the network, the cloud
await scene('latest');
ok((await cur()) === 'latest' && await has('#win .r.cur .ln'), 'latest is a link, with an arrow');
ok((await facts()).includes('leads to D:\\builds\\releases\\2026-12'), 'its facts say where it leads');
await press('ArrowRight');
ok((await crumbs()).replace(/\s+/g, ' ').endsWith('Data (D:) › builds › releases › 2026-12'), 'going into it draws the target\'s real path');
await press('Alt+ArrowLeft', 'ArrowDown');
ok((await cur()) === 'old' && (await facts()).includes('leads to nowhere'), 'a link to nothing says so');
await scene('pictures');
ok((await page.locator('#lb6 .thumb').count()) >= 8, 'a folder of images inside a place starts its rows with pictures');
ok((await page.locator('#win img').count()) === 0, 'drawn, not loaded');
await goTo('~\\Pictures\\harbour');
ok((await page.locator('#cols .thumb').count()) === 0 && (await cur()) === 'IMG_0412.JPG', 'outside a place, an image row keeps its icon');
await press(' ');
ok(await has('#win .pane.side .pic'), 'and Space shows the picture');
await page.locator('#win .tabs [data-act="split"]').click();
await scene('many');
ok((await page.locator('#lb3 .r').count()) < 80, 'a folder of 100,000: only the rows near the view are in the page');
await press('End');
ok((await cur()) === 'reading-100000.csv', 'End goes to entry 100,000');
ok((await page.locator('#lb3 .r').count()) < 80, 'still only the rows near the view');
ok(!(await has('#lb3 .r.end')), 'and it ends with nothing special');
await press('PageUp');
ok(/^reading-999\d\d\.csv$/.test(await cur()), 'PageUp moves a page');
await scene('cap');
ok((await text('#lb3 .r.end')) === 'the first 100,000 of 812,113', 'a folder over the cap ends with the first 100,000 of the count');
await scene('net');
ok((await text('#cols .c[data-col="1"]')).includes('Reading…'), 'the network drive shows Reading… while it lists');
await page.waitForFunction(() => !!document.querySelector('#lb1 .r'));
ok((await rows(1)).join('|') === 'handbook|minutes|rota.csv', 'then its names');
ok((await text('#cols .c[data-col="1"] .cc')) === 'Z:\\ · NETWORK', 'its column says it is a network volume');
await scene('cloud');
ok((await facts()).includes('online only, in OneDrive'), 'a file kept online only says so');
await press('f');
ok((await note()).includes('is in no place: + adds it'), 'f outside a place says to add it first');
await scene('node');
ok((await page.locator('#win .goto').inputValue()) === 'node' && (await cur()) === 'node_modules', 'the Go to scene lands on node_modules');
await press('Escape');

// 12. macOS
await page.locator('#bench [data-act="os"][data-arg="mac"]').click();
ok((await rows(0)).join('|') === 'Home|Macintosh HD|Photos', 'macOS: Home, Macintosh HD, then the volume Photos');
await page.locator('#lb0 .r', { hasText: 'Macintosh HD' }).click();
const root = await rows(1);
ok(root.includes('Applications') && !root.includes('usr') && !root.includes('bin'), '/usr and /bin are hidden by their flag');
await press('.');
const root2 = await rows(1);
ok(root2.includes('usr') && root2.includes('tmp') && (await page.locator('#lb1 .r', { hasText: /^usr$/ }).getAttribute('class')).includes('dim'), '. shows them, dim');
await press('.');
await scene('mail');
ok((await text('#cols section.c:last-of-type')).includes('No access') && (await text('#cols section.c:last-of-type')).includes('Full Disk Access in System Settings opens it to Marxy'), '~/Library/Mail: No access, and why');
ok((await page.locator('#cols .r.on', { hasText: 'Library' }).getAttribute('class')).includes('dim'), 'the hidden Library on the path is shown, dim');
await picture('mac');
await scene('tmp');
ok((await facts()).includes('leads to /private/tmp'), '/tmp is a link to /private/tmp');
await press('ArrowRight');
ok((await crumbs()).replace(/\s+/g, ' ').endsWith('Macintosh HD › private › tmp › com.example.cache'), 'going in draws /private/tmp');
await scene('app');
ok((await cur()) === 'Preview.app' && await has('#win .r.cur .ch'), 'Preview.app is a folder');
ok((await text('#cols section.c:last-of-type .cc')).toLowerCase().includes('an application'), 'its kind is said with its listing');
await scene('usr');
ok((await crumbs()).replace(/\s+/g, ' ').endsWith('usr › share › dict') && (await cur()) === 'dict', 'Go to /usr/share goes there');
await goTo('/Volumes/Photos');
ok((await crumbs()).replace(/\s+/g, ' ').endsWith('This computer › Photos › DCIM'), 'a volume\'s path starts at This computer');

// 13. what it loaded and what went wrong
const ad = await page.evaluate(() => { const lb = document.activeElement; const id = lb && lb.getAttribute('aria-activedescendant'); return !!(id && document.getElementById(id)); });
ok(ad, 'the focused column names its cursor row');
const outside = requests.filter((u) => u !== self);
ok(outside.length === 0, 'loads nothing but itself: ' + outside.join(', '));
ok(errors.length === 0, 'no errors: ' + errors.join(' ; '));

if (o.pictures) for (const name of ['columns', 'beside', 'hidden', 'mac']) {
  const kb = fs.statSync(path.join(here, name + '.png')).size / 1024;
  ok(kb < 400, `${name}.png is under 400 KB (${kb.toFixed(0)} KB)`);
}
console.log(`${n} checks, ${failed} failed (${o.browser})`);
await browser.close();
process.exit(failed ? 1 : 0);
