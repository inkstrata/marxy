// Builds the prototype, clicks through it and checks what the drawn window then says. Run from the repository's root:
//   node work/reports/2026-12-12-look-kit/check.mjs [--pictures] [--scale <n>] [--browser msedge|chrome|chromium]
//   --pictures      also write the report's pictures of the drawn window beside this file
//   --scale <n>     device pixels per CSS pixel in the pictures (default 1)
//   --browser <b>   msedge (default, as the shots tool), chrome or chromium
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from './build.mjs';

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

const { out } = await build();
const browser = await chromium.launch({ ...(o.browser === 'chromium' ? {} : { channel: o.browser }), headless: true });
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: o.scale });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
const requests = [];
page.on('request', (r) => requests.push(r.url()));
await page.goto(pathToFileURL(out).href);
await page.waitForFunction(() => document.fonts.status === 'loaded');

let failed = 0;
let n = 0;
const ok = (cond, what) => { n += 1; if (!cond) { failed += 1; console.log('FAIL ' + what); } };
const count = (sel) => page.locator(sel).count();
const has = async (sel) => (await count(sel)) > 0;
const sees = async (sel) => (await count(sel)) > 0 && page.locator(sel).first().isVisible();
const flat = (s) => s.replace(/\s+/g, ' ').trim();
const text = async (sel) => ((await count(sel)) ? flat(await page.locator(sel).first().innerText()) : '');
const texts = (sel) => page.locator(sel).evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
const width = (sel) => page.locator(sel).first().evaluate((e) => Math.round(e.getBoundingClientRect().width));
const attr = (sel, a) => page.locator(sel).first().getAttribute(a);
// A token as the drawing painted it on an element: the page's or the window's.
const token = (sel, name) => page.locator(sel).first().evaluate((e, k) => e.style.getPropertyValue(k), name);
const luma = (hex) => { const v = parseInt(hex.replace('#', ''), 16); return (0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255)) / 255; };
const lumaRgb = (rgb) => { const [r, g, b] = rgb.match(/\d+/g).map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
const st = () => page.evaluate(() => JSON.parse(JSON.stringify({ id: S.st.id, mode: S.st.mode, tweaks: S.st.tweaks, mine: S.st.mine.map((m) => m.name), look: S.look, drawer: S.drawer, tab: S.tab, hover: S.hover, before: S.before, view: S.view, cur: S.cur, focus: S.focus, sideW: S.sideW, changed: changed() })));
const press = async (...keys) => { for (const k of keys) await page.keyboard.press(k); };
// Away from every row, so that no rest starts a preview while keys are checked.
const still = () => page.mouse.move(760, 980);
const focusLooks = () => page.locator('[data-panel="looks"] .phead').click();
const focusDials = () => page.locator('[data-panel="dials"] .dhead h2').click();
const bench = (ctl, v) => page.locator(`#bench [data-ctl="${ctl}"]${v === undefined ? '' : `[data-v="${v}"]`}`).click();
const start = async () => { await bench('reset'); await still(); };
// A row of the Dials opened, whether or not it was open before (a click on an open row shuts it).
const openRow = async (id) => { if ((await attr(`.sec[data-id="${id}"]`, 'aria-expanded')) !== 'true') await page.locator(`.sec[data-id="${id}"]`).click(); };
// A notice left from an earlier step would cover part of the picture, so it is let go first.
const picture = async (name) => {
  if (!o.pictures) return;
  await page.evaluate(() => { if (S.say) { S.say = ''; render(); } });
  await page.waitForTimeout(150);
  await page.locator('#win').screenshot({ path: path.join(here, name + '.png') });
};
const PAGE = '[data-pane="page"]';

// 1. at start: Look holds the Drawer and the Side, the open document is the Page
ok((await page.title()) === 'Look as a kit: a prototype', 'the page is titled');
const box = await page.locator('#win').boundingBox();
ok(Math.round(box.width) === 1440 && Math.round(box.height) === 900, 'the window is drawn at 1440 by 900');
ok((await width('.rail')) === 44 && (await width('.panel.drawer')) === 316 && (await width(PAGE)) === 740 && (await width('.panel.side')) === 340, 'rail 44, drawer 316, page 740, side 340');
ok((await sees('.panel.drawer[data-panel="looks"]')) && (await sees('.panel.side[data-panel="dials"]')), 'the Looks panel in the Drawer, the Dials in the Side');
ok((await attr('[data-act="look"]', 'aria-pressed')) === 'true', 'the rail lights Look');
const nLooks = await page.evaluate(() => E.allLooks(S.st).length);
ok(nLooks >= 26 && (await count('.panel.drawer .lrow')) === nLooks, `every look is a row (${nLooks})`);
ok((await attr('#win', 'data-look')) === 'ink' && (await attr(PAGE, 'data-look')) === 'book', 'the window wears Ink; the Page wears Book, by the reading rule');
ok((await text('[data-panel="looks"] .phead')) === 'Look Ink on the window · Book on this page', 'the Looks head says both');
ok((await text('[data-panel="dials"] .dhead h2')) === 'Book' && (await text('[data-panel="dials"] .who')) === 'on this page, by a rule', 'the Dials change the look the Page wears');
ok((await text('.why li')) === 'Book, because: files in reading/ use Book', 'Why says which rule');
ok(/This pane 740 px/.test(await text('.facts')), 'and how wide the pane is');
ok((await text('.lrow[data-id="ink"] .tag')) === 'WORN' && (await text('.lrow[data-id="book"] .tag')) === 'THIS PAGE', 'the rows mark the look worn and the look on this page');
const rowBg = (id) => page.locator(`.lrow[data-id="${id}"]`).evaluate((e) => getComputedStyle(e).backgroundColor);
ok(lumaRgb(await rowBg('paper')) > 0.8 && lumaRgb(await rowBg('black')) < 0.03, 'each row is drawn in its own look: Paper light, Black black');
ok((await count('.sec')) === 7 && (await attr('.sec[data-id="tone"]', 'aria-expanded')) === 'true', 'seven rows of dials, Tone open');
ok((await texts('.sec .s')).every((t) => t.length > 8), 'each row says where it stands while shut');
ok((await sees('[data-measure] .grip')) && (await text('[data-measure] .ml')) === '60 characters', 'the measure edge stands on the Page, at 60 characters');
await picture('kit');

// 2. resting on a look previews it on the Page alone
await page.locator('.lrow[data-id="ember"]').hover();
await page.waitForFunction(() => S.hover === 'ember');
ok((await attr(PAGE, 'data-look')) === 'ember' && (await attr('#win', 'data-look')) === 'ink', 'resting on Ember: the Page shows it, the window stays Ink');
ok((await st()).id === 'ink' && !(await st()).changed, 'and nothing is chosen or written');
ok((await text(`${PAGE} .chip`)).startsWith('Seeing Ember'), 'the Page says what it is showing');
ok((await text('[data-panel="dials"] .dhead h2')) === 'Book', 'the Dials stay on the look the Page wears');
await picture('preview');
await still();
await page.waitForFunction(() => S.hover === null);
ok((await attr(PAGE, 'data-look')) === 'book' && !(await has(`${PAGE} .chip`)), 'leaving the list brings the Page back');

// 3. keys in the list: a move previews, l wears, Esc gives the Page back
const order = await page.evaluate(() => { const ids = E.allLooks(S.st).map((l) => l.id); return E.LOOK_GROUPS.flatMap((g) => ids.filter((id) => (E.lookById(S.st, id).group ?? 'light') === g.id)); });
await focusLooks();
await still();
await press('ArrowDown');
ok((await st()).cur === order[1] && (await attr(PAGE, 'data-look')) === order[1], `↓ moves to ${order[1]} and previews it`);
await press('Escape');
ok((await st()).hover === null && (await attr(PAGE, 'data-look')) === 'book', 'Esc gives the Page back');
await press('ArrowDown', 'ArrowDown');
ok((await st()).hover === order[2], `↓ ↓ previews ${order[2]}`);
await press('l');
let s = await st();
ok(s.id === order[2] && (await attr('#win', 'data-look')) === order[2], 'l wears it on the window, as a panel\u2019s l opens');
ok((await attr(PAGE, 'data-look')) === 'book', 'and the Page keeps the look its rule gives it');
ok((await text('.say')).endsWith('is worn by the window'), 'Marxy says so');
await page.locator('[data-act="revert"]').click();
s = await st();
ok(s.id === 'ink' && !s.changed && (await page.locator('[data-act="revert"]').isDisabled()), 'Revert goes back to how it was when Look opened');

// 4. a dial is live on the Page; the window keeps its own look
const size0 = await token(PAGE, '--marxy-size-body');
const winSize0 = await token('#win', '--marxy-size-body');
await openRow('type');
ok((await attr('.sec[data-id="type"]', 'aria-expanded')) === 'true' && (await attr('.sec[data-id="tone"]', 'aria-expanded')) === 'false', 'one row open at a time');
const dial = async (key, v) => page.locator(`[data-dial="${key}"]`).evaluate((e, x) => { e.value = String(x); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
await dial('size', 24);
s = await st();
ok(s.tweaks.book?.size === 24 && s.changed, 'the size dial changes Book, the look the Page wears');
ok(parseFloat(await token(PAGE, '--marxy-size-body')) > parseFloat(size0), `the Page grows (${size0} to ${await token(PAGE, '--marxy-size-body')})`);
ok((await token('#win', '--marxy-size-body')) === winSize0, 'the window’s look is not touched');
ok(/ 24 px /.test(await text('.sec[data-id="type"] .s')), 'the row’s line says 24 px');
ok(!(await page.locator('[data-act="revert"]').isDisabled()), 'Revert is offered');

// 5. Before, held: the Page as Look found it
await page.locator('[data-act="before"]').hover();
await page.mouse.down();
ok((await st()).before && (await token(PAGE, '--marxy-size-body')) === size0, 'holding Before shows the Page as it was');
ok((await text(`${PAGE} .chip`)) === 'Before: as Look found it', 'and says so');
await page.mouse.up();
ok(!(await st()).before && (await token(PAGE, '--marxy-size-body')) !== size0, 'letting go brings the change back');
await page.locator(`${PAGE} .art h1`).click();
await page.keyboard.down('b');
ok((await st()).before, 'b held does the same');
await page.keyboard.up('b');
ok(!(await st()).before, 'and its release ends it');
await page.locator('[data-act="revert"]').click();
ok(!(await st()).changed && (await token(PAGE, '--marxy-size-body')) === size0, 'Revert undoes the dial');

// 6. Day and Night are a view of the window, never written
await page.locator('[data-act="view"][data-v="day"]').click();
s = await st();
ok(s.view === 'day' && s.mode === 'system' && !s.changed, 'Day is a view: the mode stays the system’s and nothing is written');
ok(luma(await token(PAGE, '--marxy-color-bg')) > 0.7 && luma(await token('#win', '--marxy-color-bg')) > 0.7, 'the Page and the window are seen by day');
ok((await text(`${PAGE} .chip`)).startsWith('Seen by day'), 'the Page says so');
await press('Escape');
ok((await st()).view === null && luma(await token(PAGE, '--marxy-color-bg')) < 0.2, 'Esc ends the view');

// 7. the measure, dragged on the Page itself
const grip = await page.locator('[data-measure] .grip').boundingBox();
await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
await page.mouse.down();
await page.mouse.move(grip.x + 40, grip.y + grip.height / 2, { steps: 4 });
await page.mouse.move(grip.x + 80, grip.y + grip.height / 2, { steps: 4 });
await page.mouse.up();
s = await st();
const m = s.tweaks.book?.measure;
ok(m > 64 && m <= 80, `dragging the edge sets Book’s measure (${m})`);
ok((await text('[data-measure] .ml')) === `${m} characters` && new RegExp(`A line ${m} characters`).test(await text('.facts')), 'the edge and Why both say it');
await page.locator('[data-act="revert"]').click();

// 8. any kind of document: code takes the kinds rule
await page.locator('.tab[data-id="indexer"]').click();
ok((await attr(PAGE, 'data-look')) === 'ink' && (await attr(PAGE, 'data-kind')) === 'code', 'indexer.rs on the Page, in Ink');
ok((await text('[data-panel="dials"] .dhead h2')) === 'Ink' && (await text('[data-panel="dials"] .who')) === 'on the window and this page', 'the Dials follow the Page to Ink');
ok((await texts('.why li')).some((t) => t.startsWith('Fixed-width face')) && /Face JetBrains Mono/.test(await text('.facts')) && /A line as the file has it/.test(await text('.facts')), 'Why says the kinds rule set it');
await openRow('type');
ok(/set in JetBrains Mono by the kinds rule/.test(await text('.secbody[data-sec="type"]')), 'Type says the face chosen there is for prose');
await picture('code');
await page.locator('.why [data-act="rule"][data-id="kinds"]').click();
ok(!/JetBrains Mono/.test(await text('.facts')) && !(await texts('.why li')).some((t) => t.startsWith('Fixed-width face')), 'its switch in Why turns the rule off, on this page at once');
await page.locator('[data-act="revert"]').click();
ok(/JetBrains Mono/.test(await text('.facts')), 'and Revert turns it back on');
await page.locator('.tab[data-id="build"]').click();
ok((await count(`${PAGE} .log .ln.e`)) >= 1 && (await texts('.why li')).some((t) => /\(it is a log\)/.test(t)), 'a log too, its levels in the status colours');

// 9. Try it on: the specimen and Fit are pages of the app's own
await page.locator('.trow[data-id="specimen"]').click();
ok((await st()).tab === 'specimen' && (await texts('.tab')).includes('The specimen'), 'the specimen opens as a tab');
ok((await text(`${PAGE} .crumbs`)) === 'Look › The specimen' && (await count(`${PAGE} .spec`)) === 5, 'a page of five kinds of text');
const face = (i) => page.locator(`${PAGE} .spec[data-spec="${i}"]`).evaluate((e) => e.style.getPropertyValue('--marxy-font-text'));
ok(/Literata/.test(await face(0)) && /JetBrains Mono/.test(await face(1)) && /Atkinson/.test(await face(2)), 'each kind read by its own rules: prose, code, data');
await page.locator('.trow[data-id="fit"]').click();
ok((await st()).tab === 'fit' && (await text(`${PAGE} .crumbs`)) === 'Look › Fit', 'Fit opens as a page');
ok((await text('[data-panel="dials"] .dhead h2')) === 'Book', 'it tunes the look of the document it is for: Book');
ok(/Which size is easier to read\?/.test(await text('.fit .fq')) && (await count('.fit .leaf')) === 2, 'two settings side by side, a question above');
await picture('fit');
await still();
await press('1');
ok(/Which line length/.test(await text('.fit .fq')), '1 picks the first');
await press('2', '1');
ok(await sees('.fit .done'), 'three questions, then the fit');
await page.locator('[data-act="fitkeep"]').click();
s = await st();
ok(s.tab === 'measure' && !(await texts('.tab')).includes('Fit'), 'Keep it closes Fit and the Page is the document again');
ok(s.mine.join() === 'By eye' && s.id === 'ink', 'the fit is kept as today, a look of your own called By eye; the window keeps Ink');
ok((await attr(PAGE, 'data-look')) === 'mine-by-eye' && (await text('[data-measure] .ml')) === '70 characters', 'the page it was made on wears it, at 70 characters');
ok((await text('.why li')) === 'By eye, because: files in reading/ use By eye', 'because the rule that gave the page Book now names By eye');
await page.locator('[data-act="revert"]').click();
ok((await attr(PAGE, 'data-look')) === 'book' && (await st()).mine.join() === 'By eye' && !(await st()).changed, 'Revert puts the rule back; the look kept stays kept');
await start();
await page.locator('.trow[data-id="fit"]').click();
await still();
await press('Escape');
s = await st();
ok(s.tab === 'measure' && !s.changed, 'Esc leaves Fit, changing nothing');

// 10. save as a new theme
await focusLooks();
await still();
await press('n');
await page.waitForFunction(() => document.activeElement?.id === 'savename');
await page.keyboard.type('Harbour');
await press('Enter');
s = await st();
ok(s.mine.join() === 'Harbour' && s.id === 'ink', 'n keeps the look the Page wears as a theme of your own; the window keeps Ink');
ok((await attr(PAGE, 'data-look')) === 'mine-harbour' && (await text('.why li')) === 'Harbour, because: files in reading/ use Harbour', 'the rule that gave this page Book now gives it Harbour');
ok((await text('.panel.drawer .ghead')) === 'YOURS' && (await text('.lrow[data-id="mine-harbour"] .tag')) === 'THIS PAGE', 'it heads the list, under Yours, marked as this page\u2019s');
ok(/looks\/mine-harbour\.look\.toml/.test(await text('.say')), 'Marxy says where it is kept');
await start();
await page.locator('.tab[data-id="indexer"]').click();
await focusLooks();
await still();
await press('n');
await page.waitForFunction(() => document.activeElement?.id === 'savename');
await page.keyboard.type('Quay');
await press('Enter');
ok((await st()).id === 'mine-quay' && (await attr('#win', 'data-look')) === 'mine-quay', 'from a page that wears the window\u2019s look, the window wears the new theme, as today');
await start();

// 11. the places: Look keeps the Side while another panel has the Drawer
await page.locator('.rbtn[data-id="outline"]').click();
ok((await sees('.panel.drawer[data-panel="outline"]')) && (await sees('.panel.side[data-panel="dials"]')), 'Outline takes the Drawer; the Dials keep the Side');
ok((await attr('.rbtn[data-id="outline"]', 'aria-pressed')) === 'true' && (await attr('[data-act="look"]', 'aria-pressed')) === 'true', 'the rail lights both');
await page.locator('[data-act="look"]').click();
ok(await sees('.panel.drawer[data-panel="looks"]'), 'Look on the rail brings the looks back to the Drawer');
await page.locator('[data-act="look"]').click();
s = await st();
ok(!s.look && !(await has('.panel.side')) && (await sees('.panel.drawer[data-panel="places"]')), 'and again closes Look: the Side is given back, the Drawer shows what it showed');
ok(!(await has('[data-measure]')) && (await attr('[data-act="look"]', 'aria-pressed')) === 'false', 'the measure edge goes with it');
await press('Control+Alt+t');
ok((await st()).look && (await sees('.panel.drawer[data-panel="looks"]')) && (await sees('.panel.side[data-panel="dials"]')), 'Mod+Alt+T opens Look');
await focusDials();
await press('Escape');
ok(!(await st()).look && !(await has('.panel.side')), 'Esc in the Dials gives the Side back');
await press('Control+Alt+t');

// 12. a document beside stands behind the Dials and comes back
await bench('beside', '1');
ok(/In front of indexer\.rs/.test(await text('.dhead .front')) && (await count('[data-pane]')) === 1, 'with a document beside, the Dials stand in front of it');
await press('Control+Alt+t');
ok((await count('[data-pane]')) === 2 && (await attr('[data-pane="beside"]', 'data-kind')) === 'code', 'Look closed, indexer.rs is back beside');
ok(Math.abs((await width(PAGE)) - (await width('[data-pane="beside"]'))) <= 1, 'the two panes share the room');
await press('Control+Alt+t');
ok((await count('[data-pane]')) === 1, 'Look again, and the Dials are in front once more');
await bench('beside', '0');

// 13. the other arrangement, and narrower windows
await bench('arr', 'B');
ok((await sees('.panel.drawer[data-panel="dials"]')) && (await sees('.panel.side[data-panel="looks"]')), 'arrangement B: the dials left, the looks right');
await picture('swap');
await bench('arr', 'A');
await bench('win', 'mid');
ok(!(await has('.panel.drawer')) && (await sees('.panel.side[data-panel="dials"]')) && (await count('[data-scroll="foldlooks"] .lrow')) === nLooks, 'at 1180 the looks fold into the Side, above the dials');
ok((await width(PAGE)) === 796, 'and the Page keeps 796 px');
await bench('win', 'narrow');
ok(await sees('.panel.side.over'), 'at 860 the Side lies over the Page');
await page.locator('[data-act="fold"]').click();
ok(!(await has('.panel.side')) && (await sees('.fold')), 'Fold puts it away, a tab on the edge');
await page.locator('.fold').click();
ok(await sees('.panel.side.over'), 'and the tab brings it back');
await bench('win', 'wide');

// 14. the Side's edge: the real way to see a narrower page
const edge = await page.locator('[data-edge]').boundingBox();
await page.mouse.move(edge.x + edge.width / 2, edge.y + 300);
await page.mouse.down();
await page.mouse.move(edge.x - 100, edge.y + 300, { steps: 6 });
await page.mouse.move(edge.x - 200 + edge.width / 2, edge.y + 300, { steps: 6 });
await page.mouse.up();
s = await st();
ok(s.sideW === 540 && (await width(PAGE)) === 540, `dragging the Side's edge narrows the Page (${s.sideW})`);
ok((await texts('.why li')).includes('Tightened for a 540 px pane') && /This pane 540 px/.test(await text('.facts')), 'Why shows the narrow rule at work, with its switch');
await picture('narrow');
await start();
ok((await st()).sideW === 340, 'Start again sets the Side back');

// 15. the places named; a phone
await bench('places');
ok((await texts('.tag-place')).join('|') === 'RAIL|DRAWER|PAGE|SIDE', 'Places names the four the kit uses');
await bench('places');
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForFunction(() => document.querySelector('#win').style.transform.startsWith('scale('));
const small = await page.evaluate(() => ({ w: Math.round(document.querySelector('#win').getBoundingClientRect().width), room: document.querySelector('#stage').clientWidth, over: document.documentElement.scrollWidth > document.documentElement.clientWidth }));
ok(small.w <= small.room && !small.over, 'on a phone the window is scaled to fit, and nothing runs off the side');
await page.setViewportSize({ width: 1500, height: 1000 });

// 16. the page keeps to itself
ok(requests.every((u) => u.startsWith('file:')), 'nothing is asked of the network: ' + requests.filter((u) => !u.startsWith('file:')).join(' '));
ok(errors.length === 0, 'no errors: ' + errors.join(' | '));

await browser.close();
console.log(`${n - failed} of ${n} checks pass`);
process.exit(failed ? 1 : 0);
