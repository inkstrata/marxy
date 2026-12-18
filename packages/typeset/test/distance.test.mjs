// The order the background sets paragraphs in, a jump's target set on demand, and the reach a dense page is held to. The
// idle chunks are held and drained by the test, so what is set is what the typesetter chose to set next.
// Playwright WebKit only.
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { after, before, test as nodeTest } from 'node:test';
import { webkit } from 'playwright';
import { renderCorpus, startHarness } from './harness.mjs';

const skip = !existsSync(webkit.executablePath()) && process.env.MARXY_BROWSER_TESTS_REQUIRED !== '1'
  ? 'Playwright WebKit is not installed here; MARXY_BROWSER_TESTS_REQUIRED=1 makes this a failure'
  : false;
const test = (name, fn) => nodeTest(name, { skip }, fn);

let harness;
before(async () => { if (!skip) harness = await startHarness(); });
after(async () => { await harness?.close(); });

const page10 = () => Array.from({ length: 10 }, () => renderCorpus('01-long-technical.md')).join('\n');

test('the background sets the paragraphs nearest the reading line, with none left out between them', async () => {
  const page = await harness.open(page10());
  const r = await page.evaluate(async () => {
    const doc = document.getElementById('doc');
    window.scrollTo(0, document.documentElement.scrollHeight * 0.6);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const jobs = [];
    const controller = window.typeset.attach(doc, { lineBox: window.lineBox, lastLineMinWidth: 0.33, scheduler: { schedule: (work) => jobs.push(work) } });
    await controller.ready;
    for (let i = 0; i < 6 && jobs.length > 0; i++) jobs.shift()(() => Number.POSITIVE_INFINITY);
    const ps = [...doc.querySelectorAll('p[data-marxy-s], li[data-marxy-s]')];
    const at = ps.flatMap((p, i) => (p.classList.contains('marxy-set') ? [i] : []));
    const first = at[0];
    const last = at.at(-1);
    const gaps = ps.slice(first, last + 1).filter((p) => !p.classList.contains('marxy-set') && p.getBoundingClientRect().height > 3 * window.lineBox).length;
    return { total: ps.length, set: at.length, first, last, gaps, };
  });
  assert.ok(r.set >= 20 && r.set < r.total / 2, `${r.set} of ${r.total} set`);
  assert.equal(r.gaps, 0, `${r.gaps} paragraphs between the first set (${r.first}) and the last (${r.last}) were left unset`);
  assert.ok(r.first > 0 && r.last < r.total - 1, 'the set paragraphs are in the middle of the page, round the reader');
  await page.close();
});

test('going down the page, more of what is set is below the screen than above it', async () => {
  const page = await harness.open(page10());
  const r = await page.evaluate(async () => {
    const doc = document.getElementById('doc');
    window.scrollTo(0, document.documentElement.scrollHeight * 0.5);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const jobs = [];
    const controller = window.typeset.attach(doc, { lineBox: window.lineBox, lastLineMinWidth: 0.33, scheduler: { schedule: (work) => jobs.push(work) } });
    await controller.ready;
    const before = new Set(doc.querySelectorAll('.marxy-set'));
    window.scrollBy(0, 300);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    for (let i = 0; i < 6 && jobs.length > 0; i++) jobs.shift()(() => Number.POSITIVE_INFINITY);
    const added = [...doc.querySelectorAll('.marxy-set')].filter((p) => !before.has(p));
    const below = added.filter((p) => p.getBoundingClientRect().top >= innerHeight).length;
    const above = added.filter((p) => p.getBoundingClientRect().bottom <= 0).length;
    return { below, above };
  });
  assert.ok(r.below > r.above, `${r.below} set below the screen, ${r.above} above, after a scroll down`);
  await page.close();
});

test('typesetThrough sets the paragraphs round a far target at once', async () => {
  const page = await harness.open(page10());
  const r = await page.evaluate(async () => {
    const doc = document.getElementById('doc');
    const controller = window.typeset.attach(doc, { lineBox: window.lineBox, lastLineMinWidth: 0.33, scheduler: { schedule: () => {} } });
    await controller.ready;
    const ps = [...doc.querySelectorAll('p[data-marxy-s]')];
    const far = ps.slice(Math.floor(ps.length * 0.8)).find((p) => p.getBoundingClientRect().height > 3 * window.lineBox);
    const heading = [...doc.querySelectorAll('h2')].find((h) => h.getBoundingClientRect().top > document.documentElement.scrollHeight * 0.5) ?? far;
    const wasSet = far.classList.contains('marxy-set');
    await controller.typesetThrough(far);
    const near = ps.slice(ps.indexOf(far) - 3, ps.indexOf(far) + 4).filter((p) => p.classList.contains('marxy-set')).length;
    await controller.typesetThrough(heading);
    return { wasSet, isSet: far.classList.contains('marxy-set'), near, total: ps.length, set: doc.querySelectorAll('.marxy-set').length };
  });
  assert.equal(r.wasSet, false);
  assert.equal(r.isSet, true);
  assert.ok(r.near >= 5, `${r.near} of the 7 round the target set`);
  assert.ok(r.set < r.total / 2, `${r.set} of ${r.total} set: only the target's neighbourhood`);
  await page.close();
});

test('a page past its reach is set that far and no further, and done still resolves', async () => {
  const page = await harness.open(page10());
  const r = await page.evaluate(async () => {
    const doc = document.getElementById('doc');
    const jobs = [];
    const controller = window.typeset.attach(doc, { lineBox: window.lineBox, lastLineMinWidth: 0.33, reachFor: () => 12, scheduler: { schedule: (work) => jobs.push(work) } });
    await controller.ready;
    const initial = doc.querySelectorAll('.marxy-set').length;
    for (let i = 0; i < 200 && jobs.length > 0; i++) jobs.shift()(() => Number.POSITIVE_INFINITY);
    const settled = await Promise.race([controller.done.then(() => true), new Promise((res) => setTimeout(() => res(false), 2000))]);
    const total = doc.querySelectorAll('p[data-marxy-s], li[data-marxy-s]').length;
    return { initial, set: doc.querySelectorAll('.marxy-set').length, settled, total };
  });
  assert.equal(r.settled, true);
  assert.ok(r.set - r.initial <= 12 + 40, `${r.set - r.initial} set after the first pass, against a reach of 12 (and what the observer takes near the screen)`);
  assert.ok(r.set < r.total * 0.6, `${r.set} of ${r.total} set`);
  await page.close();
});

test('the order is by height: tall gaps above the reader leave the paragraphs below set first', async () => {
  const text = 'The reader keeps a place on the page while paragraphs are set line by line and hyphenation balances the rag across ordinary prose, over several lines of text. '.repeat(3);
  const above = Array.from({ length: 12 }, () => `<p data-marxy-s="0" data-marxy-e="1" style="margin-bottom:2500px">${text}</p>`).join('');
  const below = Array.from({ length: 40 }, () => `<p data-marxy-s="0" data-marxy-e="1">${text}</p>`).join('');
  const page = await harness.open(`${above}<p data-marxy-s="0" data-marxy-e="1" id="reader">${text}</p>${below}`, { height: 600 });
  const r = await page.evaluate(async () => {
    const doc = document.getElementById('doc');
    const reader = document.getElementById('reader');
    window.scrollTo(0, reader.getBoundingClientRect().top + window.scrollY - 20);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const jobs = [];
    const controller = window.typeset.attach(doc, { lineBox: window.lineBox, lastLineMinWidth: 0.33, scheduler: { schedule: (work) => jobs.push(work) } });
    await controller.ready;
    const ps = [...doc.querySelectorAll('p')];
    const at = ps.indexOf(reader);
    const was = new Set(ps.filter((p) => p.classList.contains('marxy-set')));
    jobs.shift()(() => Number.POSITIVE_INFINITY);
    const fresh = ps.filter((p) => p.classList.contains('marxy-set') && !was.has(p));
    return { above: fresh.filter((p) => ps.indexOf(p) < at).length, below: fresh.filter((p) => ps.indexOf(p) > at).length };
  });
  assert.equal(r.above, 0, `${r.above} paragraphs above, a screen and more away, were set before those just below`);
  assert.ok(r.below >= 6, `${r.below} below`);
  await page.close();
});
