// Clicks through prototype.html and checks what its window then says. Run from the repository's root:
//   node work/reports/2026-12-12-git-kit/check.mjs [--pictures] [--browser msedge|chrome|chromium]
//   --pictures      also write panel.png, compare.png, commit-page.png and states.png beside this file: the drawn
//                   window alone, 1800 by 1080
//   --browser <b>   msedge (default, as the shots tool), chrome or chromium
import { createRequire } from 'node:module';
import fs from 'node:fs';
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
const page = await browser.newPage({ viewport: { width: 1600, height: 800 }, deviceScaleFactor: o.pictures ? 1.5 : 1 });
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
const count = (sel) => page.locator(sel).count();
const text = async (sel) => ((await count(sel)) ? (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim() : '');
const press = async (...keys) => { for (const k of keys) await page.keyboard.press(k); };
const win = () => page.locator('#win').focus();
const rows = () => count('#rows .drow[data-path]');
const tickOf = (name) => page.locator(`#rows .drow[data-path$="${name}"] .tk`).getAttribute('aria-checked');
const wordOf = (name) => text(`#rows .drow[data-path$="${name}"] .rt`);
const dec = async (key, val) => { await page.locator(`#bench [data-key="${key}"][data-val="${val}"]`).click(); await win(); };
const scene = async (id) => { await page.locator(`#scenes [data-val="${id}"]`).click(); await win(); };
const reset = async () => { await page.locator('#bench .reset').click(); await win(); };
const message = async (words) => { await press('/'); await page.keyboard.type(words); };
const pictures = [];
const picture = async (name) => {
  if (!o.pictures) return;
  await page.locator('#win').screenshot({ path: path.join(here, name + '.png') });
  pictures.push(name);
};

// 1. as it opens
await win();
ok((await rows()) === 7, 'seven changed files');
ok((await text('#subject')) === 'almanac · main, 3 ahead', 'the head says the repository, the branch and how far ahead');
ok((await text('#count')) === '1 of 7 in the commit', 'what git already holds staged starts ticked');
ok((await tickOf('sources.md')) === 'mixed' && (await wordOf('sources.md')) === 'part', 'a file staged with git and changed since is in part');
ok((await text('#badge')) === '1', 'the badge counts ticked files');
ok((await text('#who')) === 'as Ada Reed · signed', 'who commits, and that it is signed');
ok((await text('#line')).includes('Hooks here are not run: pre-commit, commit-msg'), 'the hooks that are not run are named');
ok((await count('#spine i')) === 3, 'the page marks its three runs of changed lines on the spine');
ok((await text('#asked')).includes('--ignore-submodules=dirty') && (await count('#asked li')) === 5, 'opening asks git five things, status among them');
ok((await count('#ledger dd.nil')) === 2, 'nothing has been written, to files or the repository');

// 2. ticks
await press('Space');
ok((await tickOf('03-tides.md')) === 'true' && (await text('#count')) === '2 of 7 in the commit' && (await text('#badge')) === '2', 'Space ticks the row under the cursor');
ok((await text('#asked')).includes('a tick is Marxy’s own') && (await count('#ledger dd.nil')) === 2, 'a tick asks git nothing and writes nothing');
await press('j', 'j', 'j', 'Space');
ok((await text('#note')).includes('kept by a filter') && (await text('#count')) === '2 of 7 in the commit', 'a file behind a filter takes no tick, and says why');
await press('j', 'j', 'Space');
ok((await tickOf('sources.md')) === 'false', 'part, then out');
await press('Space');
ok((await tickOf('sources.md')) === 'true', 'out, then in');
await press('Space');
ok((await tickOf('sources.md')) === 'mixed', 'in, then the part git holds');
await press('j', 'Space');
ok((await text('#note')).includes('submodule'), 'a submodule takes no tick');

// 3. compare
await press('k', 'k', 'k', 'k', 'k', 'k', '~');
ok((await count('#side')) === 1 && (await text('#cmpcounts')).includes('the last commit (7c1d2e9)'), 'the tilde opens Compare in the Side, against the last commit');
ok((await text('#cmpcounts')).includes('+3 −2') && (await count('#side mark')) >= 4, 'with its counts and the changed words marked');
ok((await text('#asked')).includes('cat-file --filters 7c1d2e9:chapters/03-tides.md'), 'the committed file is read through the shadow');
await picture('compare');
await press('Escape');
ok((await count('#side')) === 0, 'Esc closes the Side');

// 4. the message, and the commit
await message('Tides: say first and second');
ok((await page.locator('#field').inputValue()) === 'Tides: say first and second', 'the slash goes to the field');
await press('Escape');
await picture('panel');
await press('/', 'Enter');
ok((await text('#note')) === 'Committed 2 files to main · 3f9c2ab', 'Enter in the field commits what is ticked');
ok((await rows()) === 6 && (await text('#count')) === '0 of 6 in the commit', 'the committed file leaves the list');
ok((await count('#badge')) === 0, 'and the badge goes');
ok((await wordOf('sources.md')) === '' && (await tickOf('sources.md')) === 'false', 'the file committed in part stays, with the rest of its change');
ok((await text('#lastcommit')).includes('3f9c2ab') && (await text('#lastcommit')).includes('Tides: say first and second'), 'the last commit is the one just made');
ok((await count('#asked li')) === 6 && (await text('#asked')).includes('update-ref -m "commit: Tides: say first and second" HEAD 3f9c2ab 7c1d2e9'), 'six steps, the last a compare-and-swap of the branch');
ok((await text('#asked')).includes('commit-tree -S'), 'signed, with the key passed by name');
ok((await text('#ledger')).includes('main: 7c1d2e9 → 3f9c2ab') && (await text('#ledger')).includes('the index: 2 entries'), 'the repository was written once, at Commit');
ok((await count('#ledger dd.nil')) === 1 && (await page.locator('#field').inputValue()) === '', 'no file was written, and the field is clear');

// 5. take it back
await page.locator('#lastcommit').click();
ok((await text('#foot')).includes('take it back'), 'the foot offers to take the commit back');
await press('u');
ok((await rows()) === 7 && (await tickOf('03-tides.md')) === 'true' && (await tickOf('sources.md')) === 'mixed', 'taken back: the files return, ticked as they were');
ok((await page.locator('#field').inputValue()) === 'Tides: say first and second', 'and the message returns to the field');
ok((await text('#ledger')).includes('main: 3f9c2ab → 7c1d2e9') && (await text('#asked')).includes('reset: take back 3f9c2ab'), 'by moving the branch back, nothing else');
await press('u');
ok((await text('#note')).includes('Only a commit made in this window'), 'a commit made elsewhere is not taken back here');

// 6. the commit page
await page.locator('#rows .drow[data-path$="03-tides.md"] .t').click();
await page.locator('#commitpage').click();
ok((await text('#docommit')) === 'Commit 2 files' && (await text('#pagemsg')) === 'Tides: say first and second', 'the commit page: what Commit would take, under the message');
ok((await text('#notrun')).includes('Marxy runs none of them'), 'it says what is not run');
ok((await text('#pagewho')).includes('to main · as Ada Reed <ada@almanac.example> · signed with your key'), 'and who commits, where, and signed how');
ok((await text('#commitp')).includes('chapters/03-tides.md') && (await text('#commitp')).includes('the part staged with git'), 'the patch holds the ticked files, a part as a part');
ok(!(await text('#commitp')).includes('04-winds'), 'and no file that is not ticked');
await picture('commit-page');
await page.locator('#docommit').click();
ok((await text('#note')).startsWith('Committed 2 files') && (await count('#commitp')) === 0, 'Commit on the page commits and leaves the page');

// 7. a ticked file with unsaved changes
await reset();
await press('j', 'Space');
await message('Winds');
await press('Enter');
ok((await count('#note.needs')) === 1 && (await count('#note button')) === 3 && (await text('#note')).includes('04-winds.md has unsaved changes'), 'a ticked file with unsaved changes makes Commit ask');
ok((await rows()) === 7, 'and nothing is committed meanwhile');
await page.locator('#note button[data-how="save"]').click();
ok((await text('#note')).startsWith('Committed 2 files') && (await text('#ledger')).includes('chapters/04-winds.md, by Save'), 'Save and commit: Save wrote the file, git the repository');

// 8. restore as committed
await reset();
await press('x');
ok((await text('#note')).includes('Restored as committed: one unsaved change'), 'x restores the file as committed, as an unsaved change');
ok((await wordOf('03-tides.md')) === 'restored' && (await count('#unsavedchip')) === 1, 'the row and the page say unsaved');
ok((await text('#doc')).includes('then the morning tide') && (await count('#ledger dd.nil')) === 2, 'the page shows the committed text, and nothing was written');
await press('j', 'j', 'j', 'j', 'x');
ok((await text('#note')).includes('no committed version'), 'a new file has nothing to restore');

// 9. the decisions, the other way
await reset();
await dec('ticks', 'index');
await press('Space');
ok((await text('#asked')).includes('update-index --add --remove') && (await text('#ledger')).includes('the index: chapters/03-tides.md'), 'with git\'s index for ticks, each tick writes the repository');
await dec('sign', 'never');
ok((await text('#who')) === 'as Ada Reed · unsigned', 'never signing says unsigned where you commit');
await message('m');
await press('Enter');
ok((await text('#note')).endsWith('· unsigned') && (await count('#asked li')) === 3, 'and on the commit; with the index live a commit is three steps');
await reset();
await dec('sign', 'refuse');
await press('Space');
await message('m');
await press('Enter');
ok((await text('#note')).includes('Nothing was committed') && (await rows()) === 7, 'no commit where your git would sign');
await reset();
await dec('hooks', 'refuse');
await press('Space');
await message('m');
await press('Enter');
ok((await text('#note')).includes('pre-commit hook') && (await rows()) === 7, 'no commit where a hook would be skipped');
await reset();
await dec('badge', 'changed');
ok((await text('#badge')) === '7', 'the sketch\'s badge counts changed files');
await dec('badge', 'dot');
ok((await text('#badge')) === '1', 'with the dot, ticks still count');
await press('j', 'j', 'j', 'j', 'j', 'Space');
ok((await count('#badge.dot')) === 1, 'and a dot stands while the folder differs from the last commit');

// 10. the states
await reset();
await scene('merge');
ok((await text('#line')) === 'A merge is under way. Finish it in git.', 'a merge under way is said in one line');
ok((await count('#rows .tk:not(.off)')) === 0 && (await wordOf('04-winds.md')) === 'conflict', 'no ticks, and the conflict first');
ok(await page.locator('#field').isDisabled(), 'no message either');
await press('~');
ok((await count('#side')) === 1, 'reading still works');
await picture('states');
await scene('none');
ok((await text('#refusal')).includes('No repository here.') && (await count('#badge')) === 0, 'no repository: one line, no badge');
await scene('other');
ok((await text('#refusal')).includes('belongs to another account') && (await text('#asked')).includes('dubious ownership'), 'another account\'s repository: git refuses, Marxy does not override');
await scene('include');
ok((await text('#refusal')).includes('include another file') && (await text('#asked')).includes('no git was started'), 'an include is refused before any git starts');
await scene('detached');
ok((await text('#subject')) === 'almanac · no branch' && (await text('#line')).includes('On no branch, at 7c1d2e9'), 'on no branch, and said');
await press('Space');
await message('m');
await press('Enter');
ok((await text('#note')).includes('On no branch') && (await rows()) === 7, 'and no commit there');

// 11. the panel's chord, what was loaded, what went wrong
await scene('ok');
await press('Alt+0');
ok((await count('#win .drawer')) === 0, 'Alt+0 hides the panel');
await press('Alt+0');
ok((await count('#win .drawer')) === 1, 'and shows it');
const outside = requests.filter((u) => u !== self);
ok(outside.length === 0, 'loads nothing but itself: ' + outside.join(', '));
ok(errors.length === 0, 'no errors: ' + errors.join(' ; '));
for (const name of pictures) {
  const kb = fs.statSync(path.join(here, name + '.png')).size / 1024;
  ok(kb < 400, `${name}.png is under 400 KB (${kb.toFixed(0)} KB)`);
}
console.log(`${n} checks, ${failed} failed (${o.browser})`);
await browser.close();
process.exit(failed ? 1 : 0);
