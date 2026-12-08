// Clicks through prototype.html and checks what its window then says. Run from anywhere in the repository:
//   node work/reports/2026-12-04-mods/check.mjs [--shots <dir>] [--window] [--scale <n>] [--browser msedge|chrome|chromium]
//   --shots <dir>   also take a picture of each state into <dir>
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

const o = { shots: null, window: false, scale: 1, browser: 'msedge' };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--shots') o.shots = argv[++i];
  else if (argv[i] === '--window') o.window = true;
  else if (argv[i] === '--scale') o.scale = Number(argv[++i]);
  else if (argv[i] === '--browser') o.browser = argv[++i];
  else throw new Error(`unknown option ${argv[i]}`);
}
if (o.shots) fs.mkdirSync(o.shots, { recursive: true });

const browser = await chromium.launch({ ...(o.browser === 'chromium' ? {} : { channel: o.browser }), headless: true });
const page = await browser.newPage({ viewport: { width: 1560, height: 800 }, deviceScaleFactor: o.scale });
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
const text = (sel) => page.locator(sel).first().innerText();
const has = async (sel) => (await page.locator(sel).count()) > 0;
const shot = async (name) => {
  if (!o.shots) return;
  const file = path.join(o.shots, name + '.png');
  if (o.window) await page.locator('#win').screenshot({ path: file });
  else await page.screenshot({ path: file });
};
const mod = (name) => page.locator('#bench .brow .nm[data-act="summon"]', { hasText: new RegExp('^' + name) }).first().click();
const kind = (name) => page.locator('#bench .brow .nm[data-act="kind"]', { hasText: new RegExp('^' + name + '$') }).click();
const now = async () => (await page.locator('#bench').innerText()).split('\n').join(' | ');
const sideHead = () => text('#win .pane.side .head, #win .pane.side .phead');
const pageHead = () => text('#win .pane:not(.side) .crumbs');
const drawerName = () => text('#win .drawer .phead b');
const holds = (id) => page.locator('#bench .brow', { has: page.locator(`.nm[data-arg="${id}"]`) }).locator('.mk i.h').count();

// 1. start
ok((await drawerName()) === 'Outline', 'starts on Outline');
ok((await text('#win .drawer .phead span')).includes('fed by Markdown'), 'Outline says it is fed by Markdown');
ok(!(await has('#win .pane.side')), 'no side at start');
await shot('01-start');

// 2. Places, its page, a file beside it
await page.keyboard.press('Alt+1');
ok((await drawerName()) === 'Places', 'Alt+1 summons Places');
await page.locator('#win .drawer .row', { hasText: 'plans/' }).click();
ok((await pageHead()).includes('plans/'), 'the folder page is on the page');
ok(await has('#win .tab.own.on'), 'the folder page has a tab');
ok((await holds('places')) === 3, 'Places holds the rail, the drawer and the page');
await page.locator('#win .lrow', { hasText: 'pg16-upgrade-plan.md' }).click();
ok((await sideHead()).includes('apart · yours'), 'a file opened from the folder page stands beside, as the reader\'s');
await shot('02-folder-page-with-file-beside');
await mod('Outline');
ok((await text('#win .drawer .phead span')).includes('fed by Places'), 'a page of a mod feeds the Outline as a kind does');
await page.keyboard.press('Alt+1');
await page.keyboard.press('Escape');
ok(!(await pageHead()).includes('plans/'), 'Esc on a page of a mod leaves it');
ok(!(await has('#win .tab.own')), 'its tab leaves the row with it');
ok((await pageHead()).includes('pg16-upgrade-plan.md'), 'and the document that was there before is back');
ok(!(await has('#win .pane.side')), 'a document is not shown beside itself');

// 3. the side's rule: a mod stands in front of the reader's document, and Esc gives it back
await page.locator('#win .tabs [data-act="split"]').click();
ok((await sideHead()).includes('on-the-measure.md'), 'Split puts another document beside');
await mod('Changes');
ok((await sideHead()).includes('made from it · Changes'), 'Changes takes the side');
ok((await sideHead()).includes('Changes to pg16-upgrade-plan.md'), 'its head says what it is');
ok((await now()).includes('under it: on-the-measure.md'), 'the controls say what waits under it');
await shot('03-changes-over-the-readers-split');
await page.keyboard.press('Escape');
ok((await sideHead()).includes('on-the-measure.md') && (await sideHead()).includes('apart · yours'), 'Esc gives the side back to the reader\'s document');

// 4. transforms: the result in the side
await page.locator('#win .tabs [data-act="split"]').click();
if (await has('#win .pane.side')) await page.locator('#win .tabs [data-act="split"]').click();
ok(!(await has('#win .pane.side')), 'split toggles the reader\'s side off');
await kind('Markdown');
await mod('Transforms');
await page.locator('#win .drawer .row', { hasText: 'Sort lines' }).click();
ok((await sideHead()).includes('After: Sort lines'), 'a transform\'s result stands in the side');
await shot('04-transform-result-in-the-side');
await page.locator('#win .pane.side .tool', { hasText: 'Apply' }).click();
ok(!(await has('#win .pane.side')), 'Apply gives the side back');

// 5. a panel in the side
await mod('Metadata');
await page.locator('#win .drawer .phead button').click();
ok((await drawerName()) === 'Outline', 'the drawer is free for Outline');
ok((await sideHead()).includes('about it · Metadata'), 'Metadata stands in the side as a panel');
await shot('05-metadata-in-the-side');
await page.locator('#win .pane.side .phead button').click();
ok((await drawerName()) === 'Metadata', 'and goes back to the drawer');

// 6. Look takes all five
await mod('Look');
ok((await drawerName()) === 'Look', 'Look in the drawer');
ok((await sideHead()).includes('about it · Look'), 'Why in the side');
ok((await text('#win .strip')).includes('Tone'), 'dials in the foot');
const before = await page.locator('#win').evaluate((el) => getComputedStyle(el).backgroundColor);
await page.locator('#win .drawer .row', { hasText: 'Ember' }).click();
const after = await page.locator('#win').evaluate((el) => getComputedStyle(el).backgroundColor);
ok(before !== after, 'choosing a look changes the window');
await page.locator('#win .drawer [data-act="specimen"]').click();
ok((await pageHead()).includes('The specimen'), 'Look\'s own page is on the page');
ok(await has('#win .tab.own.on'), 'and has a tab');
ok((await holds('look')) === 5, 'Look holds all five places');
ok((await text('#win .strip')).includes('Tone'), 'its dials stand under its own page too');
await shot('06-look-takes-all-five');
await page.locator('#win .drawer [data-act="specimen"]').click();
ok((await pageHead()).includes('pg16-upgrade-plan.md'), 'closing the specimen gives the page back to the document');
await page.locator('#win .drawer .row[data-arg="0"]').click();
await mod('Look');
ok(!(await has('#win .pane.side')) && !(await has('#win .strip')), 'dismissing Look gives back the side and the foot');

// 7. Git: off, on, summoned
ok(!(await has('#win .rail [data-arg="git"]')), 'Git has no rail button while off');
await page.locator('#bench [data-act="switch"][data-arg="git"]').click();
ok(await has('#win .rail [data-arg="git"] .badge'), 'switched on, it has a button and a badge');
ok((await text('#bench pre')).includes('mods = { git = true }'), 'config.toml names it');
await page.keyboard.press('Alt+9');
ok((await drawerName()) === 'Git', 'Alt+9 summons the ninth button');
ok((await sideHead()).includes('made from it · Git'), 'its diff stands in the side');
await page.locator('#win .drawer .row', { hasText: 'indexer.rs' }).click();
ok((await pageHead()).includes('indexer.rs'), 'a row puts its file on the page');
await shot('07-git');

// 8. Backup: a page and a side, no rail button
await mod('Backup');
ok((await pageHead()).includes('Backup'), 'Backup has a page');
ok((await sideHead()).includes('The last run'), 'and its log beside');
ok(!(await has('#win .rail [data-arg="backup"]')), 'and no rail button');
ok((await text('#bench pre')).includes('mods = { git = true, backup = true }'), 'config.toml names both');
await shot('08-backup');
await mod('Backup');
ok(!(await pageHead()).includes('Backup'), 'summoned again, it leaves');

// 9. kinds
await mod('Outline');
for (const k of ['Code', 'Log', 'PDF', 'Image', 'SQLite', 'Archive', 'Mail', 'Markdown']) {
  await kind(k);
  ok((await text('#win .drawer .phead span')).includes('fed by ' + k), k + ' feeds the Outline');
}
await kind('SQLite');
ok((await text('#win .strip')).includes('stations'), 'SQLite puts its tables in the foot');
await shot('09-sqlite-strip');
await kind('Image');
ok(await has('#win .strip .th'), 'the image viewer puts its strip in the foot');
await kind('Archive');
await page.locator('#win .lrow', { hasText: 'README.md' }).click();
ok((await sideHead()).includes('made from it · Archive'), 'an archive reads an entry in the side');
await shot('10-archive-entry-in-the-side');
await mod('Changes');
ok((await sideHead()).includes('Changes'), 'a summoned mod outranks the kind\'s side');
await page.keyboard.press('Escape');
ok((await sideHead()).includes('Archive'), 'and gives it back');
await kind('PDF');
ok(!(await has('#win .pane.side')), 'a kind\'s side leaves with its page');
await page.locator('#win .tool', { hasText: 'Two across' }).click();
ok((await sideHead()).includes('the same · PDF'), 'two pages across is the same document in the side');
await kind('Mail');
await page.locator('#win .lrow', { hasText: 'tide-table.pdf' }).click();
ok((await sideHead()).includes('made from it · Mail'), 'an attachment stands beside the message');
await kind('Markdown');
await page.locator('#win .seg button', { hasText: 'Beside' }).click();
ok((await sideHead()).includes('the same · Markdown'), 'Source beside Read is the same document in the side');
await shot('11-read-beside-source');
await page.locator('#win .seg button', { hasText: 'Read' }).click();

// 10. order
await page.locator('#bench [data-act="up"][data-arg="outline"]').click();
const order = await page.locator('#win .rail .rb').evaluateAll((els) => els.map((e) => e.dataset.arg));
ok(order.indexOf('outline') < order.indexOf('metadata'), 'Outline moved before Metadata in the rail');
ok((await text('#bench pre')).includes('rail = ["places", "-", "outline", "metadata"'), 'config.toml says the order');
await page.keyboard.press('Alt+1');
await page.keyboard.press('Alt+2');
ok((await drawerName()) === 'Outline', 'Alt+2 follows the rail\'s order');

// 11. names
await page.locator('#bench select[data-name="unit"]').selectOption('kit');
ok((await text('#bench h1')).includes('kits'), 'the name changes everywhere');
ok((await text('#bench pre')).includes('kits = {'), 'and in config.toml');
await page.locator('#bench select[data-name="side"]').selectOption('Facing');
await page.locator('#bench [data-act="split"]').first().click();
ok((await text('#win .pane.side .tag')).toUpperCase() === 'FACING', 'the side\'s tag takes the new name');
await shot('12-other-names');
await page.locator('#bench select[data-name="unit"]').selectOption('mod');
await page.locator('#bench select[data-name="side"]').selectOption('Side');

// 12. narrow
await page.locator('#bench [data-act="narrow"]').first().click();
const pos = await page.locator('#win .drawer').evaluate((el) => getComputedStyle(el).position);
ok(pos === 'absolute', 'narrow: the drawer lies over the page');
const spos = await page.locator('#win .pane.side').evaluate((el) => getComputedStyle(el).position);
ok(spos === 'absolute', 'narrow: the side lies over the page');
await shot('13-narrow');
await page.locator('#bench [data-act="narrow"]').first().click();
await page.locator('#bench [data-act="labels"]').first().click();
ok(!(await page.locator('#win .tag').first().isVisible()), 'names on the window can be hidden');
await shot('14-no-names');

// 13. every row of the controls once more, for errors only
for (const m of ['Places', 'Metadata', 'Outline', 'Links', 'Search', 'Transforms', 'Export', 'Versions', 'Git', 'Look', 'Settings', 'Clip', 'Changes', 'Tray', 'Backup']) await mod(m);
await page.locator('#win .rail [data-arg="settings"]').click();
ok((await drawerName()) === 'Settings', 'Settings from the rail');
ok((await text('#win .drawer .pbody')).includes('rail = ['), 'Settings shows the same config lines');

const outside = requests.filter((u) => !u.startsWith('file:'));
ok(outside.length === 0, 'loads nothing from outside: ' + outside.join(', '));
ok(errors.length === 0, 'no errors: ' + errors.join(' ; '));
console.log(`${n - failed} of ${n} checks passed`);
await browser.close();
process.exit(failed ? 1 : 0);
