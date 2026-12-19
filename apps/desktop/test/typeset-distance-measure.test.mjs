// What typesetting a page costs the main thread, in the engine's own task time (CDP `TaskDuration`), not wall clock:
// a long prose page and a dense one, both built from the corpus fixtures, opened over the memory shell in Chromium (the
// Windows window's engine). Each is measured to the last set paragraph (capped), and again for a jump to the end of the
// page. The numbers are printed as one JSON line each, for a pull request to quote; nothing here fails on a time.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { after, test as nodeTest } from 'node:test';
import { launchChromium, noChromium } from '../../../scripts/playwright-webkit.mjs';
import { harnessBase, routeSkeleton } from './support/two-pane.mjs';

const test = (name, fn) => nodeTest(name, { skip: noChromium(), timeout: 400_000 }, fn);
const fixture = (name) => readFileSync(new URL(`../../../fixtures/corpus/${name}`, import.meta.url), 'utf8');

/** `text` repeated to about `kb` KB, a blank line between the copies. */
const repeated = (text, kb) => Array.from({ length: Math.ceil((kb * 1024) / text.length) }, () => text).join('\n\n');

/** The most the wait for the last set paragraph may take, so a dense page is measured where it stands. */
const CAP_MS = 120_000;

let browser;
after(async () => browser?.close());

async function open(text) {
  browser ??= await launchChromium();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const base = await harnessBase();
  await routeSkeleton(page, base);
  await page.goto(`${base}app.html`);
  await page.waitForFunction(() => typeof window.marxyApp?.start === 'function');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const taskMs = async () => ((await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value) * 1000;
  const before = await taskMs();
  await page.evaluate(async (text) => {
    const path = '/r/measure.md';
    const { createMemoryShell } = await import('/src/shell/memory.ts');
    const { startApp } = await import('/src/app.ts');
    const shell = createMemoryShell({ [path]: new TextEncoder().encode(text) });
    window.__typesetDone = false;
    const mark = shell.mark.bind(shell);
    shell.mark = async (name, t, data) => {
      if (name === 'typeset_done') window.__typesetDone = true;
      return mark(name, t, data);
    };
    const handle = await startApp(shell, { argv: [path] });
    await handle.ready;
    await handle.contentComplete();
  }, text);
  return { page, taskMs, before };
}

const counts = (page) =>
  page.evaluate(() => ({
    elements: document.querySelector('#doc').getElementsByTagName('*').length,
    paragraphs: document.querySelectorAll('#doc p, #doc li, #doc dd, #doc figcaption').length,
    set: document.querySelectorAll('#doc .marxy-set').length,
  }));

async function measure(label, text) {
  const { page, taskMs, before } = await open(text);
  try {
    const opened = (await taskMs()) - before;
    const started = Date.now();
    const done = await page
      .waitForFunction(() => window.__typesetDone, null, { timeout: CAP_MS, polling: 500 })
      .then(() => true, () => false);
    const toDone = (await taskMs()) - before;
    const after = await counts(page);
    // The jump: a fresh page, End, and the task time until nothing on screen is left unset.
    await page.close();
    const second = await open(text);
    const t0 = await second.taskMs();
    await second.page.evaluate(() => document.activeElement?.blur?.());
    await second.page.keyboard.press('End');
    await second.page.waitForFunction(() => document.documentElement.scrollTop > 0, null, { polling: 'raf' });
    await second.page.waitForFunction(
      () => {
        const shown = [...document.querySelectorAll('#doc p, #doc li')].filter((p) => {
          const r = p.getBoundingClientRect();
          return r.bottom > 0 && r.top < innerHeight && r.height > 0;
        });
        return shown.length > 0 && shown.every((p) => p.classList.contains('marxy-set') || p.textContent.length < 40);
      },
      null,
      { polling: 'raf', timeout: 60_000 },
    ).catch(() => {});
    const jumpMs = (await second.taskMs()) - t0;
    await second.page.close();
    console.log(`TYPESET-MEASURE ${JSON.stringify({ label, ...after, openedTaskMs: Math.round(opened), toDoneTaskMs: Math.round(toDone), done, doneWaitMs: Date.now() - started, jumpTaskMs: Math.round(jumpMs) })}`);
    assert.ok(after.paragraphs > 100, `${after.paragraphs} paragraphs`);
  } finally {
    await page.close().catch(() => {});
  }
}

test('a long prose page', () => measure('prose', repeated(fixture('15-prose-volume.md'), 1024)));
test('a dense page', () => measure('dense', repeated(fixture('32-long-reference.md'), 1024)));
