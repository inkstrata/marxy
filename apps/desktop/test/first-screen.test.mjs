// A large page is drawn from its first part while the rest of it is still parsed. The finished page is the page drawn
// whole, node for node, over the corpus and structured random documents; and while the rest is on its way, the keys, the
// links, find, the outline, a selection and Copy are right or say that they wait, and what ends the page in the middle
// (another file, Source, a change on disk) leaves nothing behind.
// The parse worker's answers are held in the page (`holdRest`), so "before the rest is in" is an exact moment.
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { test as nodeTest } from 'node:test';
import { fileURLToPath } from 'node:url';
import { generated, generatedHostile, random } from '../../../packages/core/src/parse/testing/structured.ts';
import { bootTwoPanes, harnessBase } from './support/two-pane.mjs';
import { holdBudget, inFreshPage, recordTiming, skip, until, withApp } from './support/kit.mjs';
import { launchChromiumSkippable, launchWebkit, skippingWithoutChromium } from '../../../scripts/playwright-webkit.mjs';
import { generateLarge } from '../../../scripts/perf-harness.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 300_000 }, fn);
const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const corpus = new URL('../../../fixtures/corpus/', import.meta.url);

/** Run in the page: each text joined to its first part at each size, against the page a whole render makes. */
async function joinEach({ texts, core }) {
  const root = core.replaceAll('\\', '/').replace(/^(?!\/)/, '/');
  const imp = (p) => import(`/@fs${root}packages/core/src/${p}`);
  const { renderDocumentSafeHtml } = await imp('render/pipeline.ts');
  const { parseMarkdown } = await imp('parse/parse.ts');
  const { parseFirstPart } = await imp('parse/first-part.ts');
  const { DEFAULT_POLICY } = await imp('sanitize/policy.ts');
  const { joinRest, preparePart } = await import('/src/view/first-screen.ts');
  const { mountProgressively } = await import('/src/render/progressive.ts');
  const { parseInert } = await import('/src/render/incremental.ts');
  const enc = new TextEncoder();
  const out = { joined: 0, whole: 0, none: 0, replaced: 0, wrong: [] };
  const shares = [0.1, 0.3, 0.45];
  for (const [at, { name, text }] of texts.entries()) {
    const bytes = enc.encode(text);
    const ast = parseMarkdown(bytes, { file: '/s.md' });
    const want = parseInert(renderDocumentSafeHtml(ast, DEFAULT_POLICY).html).innerHTML;
    // Every size for the ones written here, one of them in turn for the rest.
    for (const share of name.includes('seed') || name.endsWith('.md') ? [shares[at % 3]] : shares) {
      const partAst = parseFirstPart(bytes, { file: '/s.md', size: Math.floor(bytes.length * share), least: 1 });
      const part = partAst && { ast: partAst, nodeMap: null, whole: Promise.resolve() };
      const prepared = part && (await preparePart(part, DEFAULT_POLICY, () => {}, () => false));
      if (!prepared) {
        out.none++;
        continue;
      }
      const article = document.createElement('div');
      const store = { snapshot: () => ({ ast }) };
      const rest = joinRest(part, prepared, store, undefined);
      const mount = mountProgressively(article, prepared.result.html, { parsed: prepared.parsed, arriving: true });
      const how = await new Promise((done) => {
        rest.begin({
          article,
          mount,
          current: () => true,
          policy: () => DEFAULT_POLICY,
          prepare: () => {},
          parsed: () => {},
          replace: (change) => { out.replaced++; change(); },
          grew: () => {},
          joined: () => done('joined'),
          setWhole: () => done('whole'),
        });
      });
      out[how]++;
      if (how === 'whole') continue;
      mount.ensureThrough(Number.POSITIVE_INFINITY);
      await mount.complete;
      const got = article.innerHTML;
      if (got !== want) {
        let k = 0;
        while (k < got.length && got[k] === want[k]) k++;
        out.wrong.push({ name, share, got: got.slice(Math.max(0, k - 80), k + 120), want: want.slice(Math.max(0, k - 80), k + 120) });
        if (out.wrong.length > 3) return out;
      }
    }
  }
  return out;
}

test('a page joined to its first part is the page drawn whole, for the corpus and structured random documents', async () => {
  const texts = readdirSync(corpus).filter((n) => n.endsWith('.md')).sort().map((name) => ({ name, text: readFileSync(new URL(name, corpus), 'utf8') }));
  for (let seed = 1; seed <= 60; seed++) {
    texts.push({ name: `seed ${seed}`, text: generated(random(seed), 40) });
    texts.push({ name: `hostile seed ${seed}`, text: generatedHostile(random(seed), 40) });
  }
  const refs = 'First [one][far] and [two] and a note[^n].\n\n';
  const long = Array.from({ length: 60 }, (_, i) => `Paragraph ${i} of plain words.`).join('\n\n');
  texts.push({ name: 'definitions below the cut', text: `# Top\n\n${refs}${long}\n\n[far]: https://example.test/far\n[two]: https://example.test/two "Two"\n\n[^n]: The note, with [one][far].\n` });
  texts.push({ name: 'a fence across the cut', text: `${refs}${long}\n\n\`\`\`js\n${long}\n\n${long}\n\`\`\`\n\nAfter.\n\n[far]: /x\n` });
  texts.push({ name: 'an HTML block across the cut', text: `${long}\n\n<div>\n${long.replaceAll('\n\n', '\n')}\n</div>\n\nAfter [one][far].\n\n[far]: /x\n` });
  texts.push({ name: 'one long list', text: `${long}\n\n${Array.from({ length: 300 }, (_, i) => `- item ${i} [two]`).join('\n')}\n\n[two]: /y\n` });
  const base = await harnessBase();
  const seen = await inFreshPage({}, async (page) => {
    await page.goto(`${base}app.html`, { timeout: 120_000 });
    return page.evaluate(joinEach, { texts, core: repoRoot });
  });
  assert.deepEqual(seen.wrong, []);
  assert.ok(seen.joined > 60, `joined in parts: ${seen.joined} (${seen.whole} set whole, ${seen.none} with no first part)`);
  assert.ok(seen.replaced > 3, `blocks drawn again for what was defined below the cut: ${seen.replaced}`);
});

const para = (i) => `Paragraph ${i} with *some* words to fill the line, and a zephyr${i % 50 === 0 ? ' squall' : ''}.`;
const paras = (from, n) => Array.from({ length: n }, (_, i) => para(from + i)).join('\n\n');
const BIG = `# Big\n\nThe first paragraph, with [a reference][far], a note[^n] and [a way down](#the-far-heading).\n\n${paras(0, 40)}\n\n## A near heading\n\n${paras(40, 3)}\n\n## The next one\n\n${paras(43, 1157)}\n\n${Array.from({ length: 6000 }, (_, i) => `- item ${i} of a list that is 300 KB long, all told`).join('\n')}\n\n## The far heading\n\n${paras(2000, 900)}\n\n[far]: https://example.test/far\n\n[^n]: The note itself.\n`;
const FILES = { '/r/home.md': '# Home\n\nStart here.\n', '/r/small.md': '# Small\n\nA short one.\n', '/r/big.md': BIG };

/** The parse worker's pieces of the whole wait until `letRest`; its first part is let through, or with `whole`, refused. */
const holdRest = (page, { whole = false } = {}) =>
  page.evaluate((whole) => {
    const Real = window.Worker;
    window.__held = [];
    window.__first = 0;
    window.__holding = !whole;
    window.Worker = class extends Real {
      set onmessage(fn) {
        super.onmessage = (event) => {
          const { data } = event;
          if (data && 'first' in data) {
            if (data.first) window.__first++;
            return fn(whole ? { data: { id: data.id, first: null } } : event);
          }
          if (window.__holding && data && 'piece' in data) return void window.__held.push(() => fn(event));
          return fn(event);
        };
      }
    };
  }, whole);
const letRest = (page) =>
  page.evaluate(() => {
    window.__holding = false;
    for (const go of window.__held.splice(0)) go();
  });
/** Opens the big file and comes back once its first part is on the page and nothing of the rest is. */
async function openHeld(page) {
  await holdRest(page);
  await page.evaluate(() => window.__marxyHandle.open('/r/big.md'));
  await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Big' && window.__held.length > 0);
}
const run = (page, id) =>
  page.evaluate(async (id) => {
    const { commands } = await import('/src/commands/index.ts');
    const { buildAppContext } = await import('/src/selection/bind.ts');
    await commands().find((c) => c.id === id).run(buildAppContext(window.__marxyHandle));
  }, id);
/** How many whole parses this page's own thread has made. */
const parses = (page) =>
  page.evaluate(async (at) => (await import(at)).parseCount(), `/@fs${repoRoot.replaceAll('\\', '/').replace(/^(?!\/)/, '/')}packages/core/src/parse/parse.ts`);
/** The plain text last put on the clipboard, or null. */
const lastCopy = () => {
  const write = window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1);
  return write ? new TextDecoder().decode(write.args[0].find((r) => /plain/.test(r.type)).bytes) : null;
};
const copied = (page) => page.evaluate(lastCopy);
const text = (page, selector) => page.evaluate((s) => document.querySelector(s)?.textContent ?? null, selector);

test('the app shows the first part, and the finished page is the one it shows when drawn whole', async () => {
  const pages = [];
  for (const whole of [true, false]) {
    await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
      await holdRest(page, { whole });
      await page.evaluate(() => window.__marxyHandle.open('/r/big.md'));
      if (!whole) {
        await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Big');
        assert.match(await text(page, '#doc'), /The first paragraph, with \[a reference\]\[far\]/, 'a reference with no definition yet is its text');
        await letRest(page);
      }
      await app.contentComplete();
      await app.typesetIdle();
      pages.push(await page.evaluate(() => ({ first: window.__first, html: document.getElementById('doc').innerHTML, working: document.querySelector('[data-marxy-working]') !== null })));
    });
  }
  const [drawnWhole, joined] = pages;
  assert.ok(joined.first === 1, 'the page was drawn from its first part');
  assert.equal(joined.working, false);
  assert.match(joined.html, /href="https:\/\/example\.test\/far"/);
  assert.match(joined.html, /The note itself/);
  assert.ok(joined.html === drawnWhole.html, 'the two pages are the same');
});

test('before the rest is in: keys move the cursor in the part, a key past it and a link wait, and all are right after', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    const before = await parses(page);
    const cursor = () => text(page, '#doc .marxy-selected');
    await page.keyboard.press('j');
    await page.keyboard.press('j');
    await until(page, () => /^Paragraph \d+ with/.test(document.querySelector('#doc .marxy-selected')?.textContent ?? ''));
    // A run of parts, and a heading with its section.
    await page.keyboard.press('Shift+J');
    await until(page, () => document.querySelectorAll('#doc .marxy-selected').length === 2);
    await page.keyboard.press(']');
    await until(page, () => document.querySelector('#doc .marxy-selected')?.textContent === 'A near heading' && document.querySelectorAll('#doc .marxy-in-section').length === 3);
    // The last part of the file is not here: the key waits for it, and so does the one after it.
    await page.keyboard.press('Shift+G');
    await page.keyboard.press('k');
    await app.frames(3);
    assert.equal(await cursor(), 'A near heading', 'the cursor stays until the end of the page is here');
    assert.equal(await parses(page), before, 'the keys made no parse on the page');
    await letRest(page);
    await until(page, (want) => (document.querySelector('#doc .marxy-selected')?.textContent ?? '').startsWith(want), 'Paragraph 2899 ');
    await app.contentComplete();
  });
  // An operation on what was selected in the part waits for the whole parse, made elsewhere, and acts on what was selected
  // when it was asked for, wherever the cursor has gone since.
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    const before = await parses(page);
    await page.keyboard.press(']');
    await until(page, () => document.querySelector('#doc .marxy-selected')?.textContent === 'A near heading');
    const ran = run(page, 'copy-as.markdown');
    await app.frames(3);
    await page.keyboard.press('j');
    await until(page, () => /^Paragraph 40 /.test(document.querySelector('#doc .marxy-selected')?.textContent ?? ''));
    assert.equal(await copied(page), null, 'nothing is copied before the parse is in');
    await letRest(page);
    await ran;
    assert.equal((await until(page, lastCopy)).trim(), `## A near heading\n\n${paras(40, 3)}`);
    assert.equal(await parses(page), before, 'the copy made no parse on the page');
  });
  // The cursor of the part is the whole page's when it comes: the next key goes on from it.
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    await page.keyboard.press('j');
    await until(page, () => document.querySelector('#doc .marxy-selected') !== null);
    const at = Number(/Paragraph (\d+)/.exec(await text(page, '#doc .marxy-selected'))?.[1]);
    await letRest(page);
    await app.contentComplete();
    await page.keyboard.press('j');
    await until(page, (want) => (document.querySelector('#doc .marxy-selected')?.textContent ?? '').startsWith(want), `Paragraph ${at + 1} `);
  });
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await openHeld(page);
    await page.click('#doc a[href="#the-far-heading"]');
    await letRest(page);
    await until(page, () => {
      const h = [...document.querySelectorAll('#doc h2')].find((el) => /The far heading/.test(el.textContent));
      if (!h) return false;
      const { top } = h.getBoundingClientRect();
      return top >= 0 && top < innerHeight;
    });
  });
});

/** The middle of the paragraph that begins with `start`, for a real press there. */
const middleOf = (page, start) =>
  page.evaluate((start) => {
    const box = [...document.querySelectorAll('#doc p')].find((p) => p.textContent.startsWith(start)).getBoundingClientRect();
    return [box.left + 60, box.top + box.height / 2];
  }, start);
const selected = (page) => page.evaluate(() => [...document.querySelectorAll('#doc .marxy-selected')].map((el) => el.textContent.slice(0, 12)));

test('before the rest is in: a click selects, the bar and the menu offer the verbs, and no parse is made on the page', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    const before = await parses(page);
    await page.mouse.click(...(await middleOf(page, 'Paragraph 1 ')));
    await until(page, () => /^Paragraph 1 /.test(document.querySelector('#doc .marxy-selected')?.textContent ?? ''));
    const bar = () => page.evaluate(() => [...document.querySelectorAll('.marxy-verb-bar:not([hidden]) [data-marxy-verb]')].map((b) => b.getAttribute('data-marxy-verb')));
    const offered = await bar();
    assert.ok(offered.includes('cursor.copy') && offered.includes('cursor.menu'), `the bar's verbs: ${offered}`);
    // A Shift+click takes the blocks between, and the bar says how many.
    await page.keyboard.down('Shift');
    await page.mouse.click(...(await middleOf(page, 'Paragraph 3 ')));
    await page.keyboard.up('Shift');
    assert.deepEqual(await selected(page), ['Paragraph 1 ', 'Paragraph 2 ', 'Paragraph 3 ']);
    assert.match(await text(page, '.marxy-verb-bar-what'), /3/);
    // The right button selects what it is pressed on and opens its menu; Copy source waits for the parse, and is that part's.
    await page.mouse.click(...(await middleOf(page, 'Paragraph 2 ')), { button: 'right' });
    await page.waitForSelector('[role="menu"]');
    assert.deepEqual(await selected(page), ['Paragraph 2 ']);
    const rows = await page.evaluate(() => [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((r) => r.textContent));
    assert.ok(rows.some((r) => r.startsWith('Copy source')), `the menu: ${rows.join(' | ')}`);
    assert.equal(await parses(page), before, 'nothing so far was parsed on the page');
    await page.evaluate(() => [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].find((r) => r.textContent.startsWith('Copy source')).click());
    await app.frames(3);
    assert.equal(await copied(page), null);
    await letRest(page);
    assert.equal((await until(page, lastCopy)).trim(), para(2));
    await app.contentComplete();
    assert.deepEqual(await selected(page), ['Paragraph 2 '], 'what was selected is still selected on the whole page');
    assert.deepEqual(await bar(), offered, 'the whole page offers the verbs the first part did');
    assert.equal(await parses(page), before);
  });
});

test('before the rest is in: every kind of part has its menu, with no parse made on the page, and a change waits and lands', async () => {
  const shapes = '```json\n{ "a": 1 }\n```\n\n| one | two |\n| --- | --- |\n| cell | b |\n\n- [ ] a task\n- [ ] another\n\n> quoted words\n\nA line with a [web link](https://example.test/x) in it.\n\n## A section\n\nIts words.\n\n## After it\n\n';
  const rich = BIG.replace('# Big\n\n', () => `# Big\n\n${shapes}`);
  await withApp({ files: { ...FILES, '/r/big.md': rich }, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    const before = await parses(page);
    const heads = [];
    for (const [selector, words] of [['pre, .marxy-part', '1'], ['td', 'cell'], ['li', 'a task'], ['blockquote p', 'quoted'], ['a', 'web link'], ['h2', 'A section']]) {
      heads.push(await page.evaluate(([selector, words]) => {
        const el = [...document.querySelectorAll(`#doc :is(${selector})`)].find((e) => e.textContent.includes(words));
        el.scrollIntoView({ block: 'center' });
        const { left, top, height } = el.getBoundingClientRect();
        el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: left + 9, clientY: top + height / 2 }));
        const menu = document.querySelector('[role="menu"]');
        return menu && `${menu.getAttribute('aria-label')}: ${menu.querySelectorAll('[role="menuitem"]').length > 2}`;
      }, [selector, words]));
      await page.keyboard.press('Escape');
    }
    assert.deepEqual(heads, ['Code block, json: true', 'Table: true', 'Task: true', 'Paragraph: true', 'example.test: true', 'Section · A section: true']);
    assert.equal(await parses(page), before, 'no menu made a parse on the page');
    // A section is removed whole, once the parse is in, though the cursor has moved on.
    await page.keyboard.press('Escape');
    await page.evaluate(() => [...document.querySelectorAll('#doc h2')].find((h) => h.textContent === 'A section').click());
    await until(page, () => document.querySelector('#doc .marxy-selected')?.textContent === 'A section');
    await page.keyboard.press('d');
    await page.keyboard.press('j');
    await app.frames(3);
    assert.match(await text(page, '#doc'), /Its words/, 'nothing is removed yet');
    await letRest(page);
    await until(page, () => ![...document.querySelectorAll('#doc h2')].some((h) => h.textContent === 'A section'));
    await app.contentComplete();
    const now = await page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.document().snapshot().buffer.bytes));
    assert.ok(now === rich.replace('## A section\n\nIts words.\n\n', ''), 'the section went, and nothing else');
  });
});

test('before the rest is in: a change that waits is let go when the document changes under it', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    await page.mouse.click(...(await middleOf(page, 'Paragraph 5 ')));
    await until(page, () => /^Paragraph 5 /.test(document.querySelector('#doc .marxy-selected')?.textContent ?? ''));
    await page.keyboard.press('d');
    await app.frames(3);
    // A paragraph of the same length above it: what has the old range now is another paragraph.
    const put = `${para(5).replace('Paragraph 5', 'Paragraph X')}\n\n`;
    const at = BIG.indexOf(para(5));
    await page.evaluate(([at, put]) => window.__marxyHandle.document().apply({ range: { start: at, end: at }, replacement: put, label: 'type' }), [at, put]);
    await letRest(page);
    await app.contentComplete();
    await app.frames(10);
    const now = await page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.document().snapshot().buffer.bytes));
    assert.ok(now === BIG.slice(0, at) + put + BIG.slice(at), 'nothing was removed');
  });
});

test('before the rest is in: of two changes that wait, the second never acts on what the first has changed', async () => {
  const one = '## One\n\nWords one.\n\n';
  const two = '## Two\n\nWords two.\n\n';
  const big = BIG.replace('# Big\n\n', `# Big\n\n${one}${two}## Three\n\n`);
  for (const [keys, want] of [[['d', 'Shift+>'], big.replace(one, '')], [['Alt+ArrowDown', 'Alt+ArrowDown'], big.replace(one + two, two + one)]]) {
    await withApp({ files: { ...FILES, '/r/big.md': big }, open: ['/r/home.md'] }, async (page, app) => {
      await openHeld(page);
      await page.evaluate(() => [...document.querySelectorAll('#doc h2')].find((h) => h.textContent === 'One').click());
      await until(page, () => document.querySelector('#doc .marxy-selected')?.textContent === 'One');
      for (const key of keys) await page.keyboard.press(key);
      await letRest(page);
      const bytes = () => page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.document().snapshot().buffer.bytes));
      await until(page, () => document.body.textContent.includes('Not done: the document changed'));
      await app.contentComplete();
      await app.frames(10);
      assert.ok((await bytes()) === want, `${keys}: the first is made, and nothing else`);
    });
  }
});

test('before the rest is in: the link followed last is where the page stays', async () => {
  const big = BIG.replace('# Big\n\n', '# Big\n\n[far](#the-far-heading), [near](#the-next-one)\n\n');
  await withApp({ files: { ...FILES, '/r/big.md': big }, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    await page.click('#doc a[href="#the-far-heading"]');
    await page.click('#doc a[href="#the-next-one"]');
    await letRest(page);
    await app.contentComplete();
    await app.typesetIdle();
    const top = await page.evaluate(() => [...document.querySelectorAll('#doc h2')].find((h) => h.textContent === 'The next one').getBoundingClientRect().top);
    assert.ok(top >= 0 && top < 900, `the heading is at ${top}`);
  });
});

test('before the rest is in: a link to a heading of the first part goes there, and one that what follows could change waits', async () => {
  const inView = (page, heading) =>
    page.evaluate((heading) => {
      const top = [...document.querySelectorAll('#doc h2')].find((h) => h.textContent === heading)?.getBoundingClientRect().top;
      return top !== undefined && top >= 0 && top < innerHeight;
    }, heading);
  const links = '[near](#the-next-one), [as typed](#The-Next-One)';
  const big = BIG.replace('# Big\n\n', `# Big\n\n${links}\n\n`);
  await withApp({ files: { ...FILES, '/r/big.md': big }, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    const before = await parses(page);
    // An id written below as `{#The-Next-One}` would be the better answer, so this one is not settled yet.
    await page.click('#doc a[href="#The-Next-One"]');
    await app.frames(3);
    assert.equal(await inView(page, 'The next one'), false);
    await page.click('#doc a[href="#the-next-one"]');
    await until(page, () => {
      const top = [...document.querySelectorAll('#doc h2')].find((h) => h.textContent === 'The next one').getBoundingClientRect().top;
      return top >= 0 && top < innerHeight;
    });
    assert.ok(await page.evaluate(() => window.__held.length > 0), 'the rest is still held');
    assert.equal(await parses(page), before);
    await letRest(page);
    await app.contentComplete();
    await app.typesetIdle();
    assert.equal(await inView(page, 'The next one'), true, 'it is held there while the rest comes in');
  });
});

test('before the rest is in: find says it is still reading, Copy of all refuses, the outline waits', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    await page.keyboard.press(`${app.mod}+f`);
    await page.waitForSelector('.marxy-find input');
    await page.fill('.marxy-find input', 'squall');
    await until(page, () => /so far · still reading/.test(document.querySelector('.marxy-find-count')?.textContent ?? ''));
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.getElementById('doc'));
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    });
    await until(page, () => window.__marxyHandle.selection.state().selection.kind === 'text');
    await run(page, 'selection.copy-plain');
    await until(page, () => /Still reading this file · nothing was copied/.test(document.body.textContent));
    await page.evaluate(() => getSelection().removeAllRanges());
    // A query with nothing in the first part is gone to when the rest brings it.
    await page.keyboard.press(`${app.mod}+f`);
    await page.waitForSelector('.marxy-find input');
    await page.fill('.marxy-find input', 'The note itself');
    await until(page, () => document.querySelector('.marxy-find-count')?.textContent.startsWith('0 of 0 so far'));
    await letRest(page);
    await until(page, () => {
      const box = [...(CSS.highlights.get('marxy-find-current') ?? [])][0]?.getClientRects()[0];
      return document.querySelector('.marxy-find-count')?.textContent === '1 of 1' && box && box.top >= 0 && box.top < innerHeight;
    });
    await page.keyboard.press('Escape');
    await app.contentComplete();
    await page.keyboard.press(`${app.mod}+f`);
    await page.waitForSelector('.marxy-find input');
    await page.fill('.marxy-find input', 'squall');
    const squalls = [...BIG.matchAll(/squall/g)].length;
    await until(page, (n) => document.querySelector('.marxy-find-count')?.textContent.endsWith(` of ${n}`), squalls);
  });
});

test('the head says it is reading a large file until the rest of it is made, though the open has answered', async () => {
  // A megabyte is where an open is long enough to say so.
  const large = BIG.replace('## The far heading', () => `${paras(5000, 12_000)}\n\n## The far heading`);
  assert.ok(large.length > 1024 * 1024);
  await withApp({ files: { ...FILES, '/r/big.md': large }, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    // The words, and each time they went: whether the page still had more of it to come.
    const words = () => page.evaluate(() => document.querySelector('section.marxy-pane .marxy-guess')?.textContent ?? null);
    await page.evaluate(async () => {
      const { stillArriving } = await import('/src/render/progressive.ts');
      const pane = document.querySelector('section.marxy-pane');
      window.__wentWhile = [];
      new MutationObserver(() => {
        if (!pane.hasAttribute('data-marxy-working')) window.__wentWhile.push(stillArriving(document.getElementById('doc')));
      }).observe(pane, { attributes: true, attributeFilter: ['data-marxy-working'] });
    });
    const reading = `Reading ${(large.length / 1024 / 1024).toFixed(1)} MB…`;
    assert.equal(await words(), reading, 'the open has answered with the first part and the words are there');
    // The first screen is read and used, and the app has nothing left to do but the rest.
    await page.keyboard.press('j');
    await until(page, () => document.querySelector('#doc .marxy-selected') !== null);
    await app.idle();
    assert.equal(await words(), reading, 'the words stay while the rest is on its way');
    await letRest(page);
    await until(page, () => window.__wentWhile.length > 0);
    assert.deepEqual(await page.evaluate(() => window.__wentWhile), [false], 'they went once, with the whole page made');
    await until(page, () => !/^Reading /.test(document.querySelector('section.marxy-pane .marxy-guess').textContent));
    await app.contentComplete();
    assert.match(await text(page, '#doc'), /The note itself/);
  });
});

test('another file, Source, or a change on disk in the middle: the page is that one, and nothing is left', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    await page.evaluate(() => window.__marxyHandle.open('/r/small.md'));
    await letRest(page);
    await app.idle();
    assert.equal(await text(page, '#doc h1'), 'Small');
    assert.equal(await page.evaluate(() => document.getElementById('doc').children.length), 2);
    assert.equal(await page.evaluate(() => document.querySelector('[data-marxy-working]')), null);
  });
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    await run(page, 'view.mode-source');
    await until(page, () => document.querySelector('.cm-content') !== null);
    await letRest(page);
    await run(page, 'view.mode-read');
    await app.contentComplete();
    assert.match(await text(page, '#doc'), /The note itself/);
    assert.equal(await page.evaluate(() => document.querySelector('[data-marxy-working]')), null);
  });
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    const changed = `${BIG}\nA last line written meanwhile.\n`;
    await page.evaluate((t) => window.__marxyHandle.shell.writeFileAtomic('/r/big.md', new TextEncoder().encode(t)), changed);
    await letRest(page);
    await app.contentComplete();
    await until(page, () => /A last line written meanwhile/.test(document.getElementById('doc').textContent));
  });
});

test('Save As before the rest is in: the page goes on to its end under the new name', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await openHeld(page);
    const saved = await page.evaluate(() => {
      const h = window.__marxyHandle;
      h.shell.queueSaveDialog('/r/copy.md');
      return h.panes().panes[0].content.save({ as: true });
    });
    assert.equal(saved, 'saved');
    await letRest(page);
    await app.contentComplete();
    assert.match(await text(page, '#doc'), /The note itself/);
    assert.equal(await page.evaluate(() => document.querySelectorAll('#doc li').length > 6000 && document.querySelector('[data-marxy-working]') === null), true);
    await run(page, 'copy-as.markdown');
    const copied = await until(page, () => {
      const write = window.__marxyHandle.shell.calls.find((c) => c.method === 'clipboardWriteItem');
      return write ? new TextDecoder().decode(write.args[0].find((r) => /plain/.test(r.type)).bytes) : null;
    });
    assert.ok(copied.trimEnd().endsWith('[^n]: The note itself.'), 'a copy of it is the whole file');
  });
});

test('a key that waits in one pane holds up none in the other; a key after a click waits behind it', async () => {
  await withApp({ files: { ...FILES, '/r/side.md': '# Side\n\nOne.\n\nTwo.\n\nThree.\n' }, open: ['/r/home.md', '/r/side.md'] }, async (page) => {
    await holdRest(page);
    await page.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[0]));
    await page.evaluate(() => window.__marxyHandle.panes().panes[0].content.open('/r/big.md'));
    await until(page, () => window.__held.length > 0 && document.querySelector('#doc h1')?.textContent === 'Big');
    await page.keyboard.press('Shift+G');
    await page.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[1]));
    const beside = () => page.evaluate(() => window.__marxyHandle.panes().panes[1].article.querySelector('.marxy-selected')?.textContent ?? null);
    await page.keyboard.press('j');
    await until(page, () => window.__marxyHandle.panes().panes[1].article.querySelector('.marxy-selected') !== null);
    const first = await beside();
    await page.keyboard.press('k');
    await until(page, (was) => window.__marxyHandle.panes().panes[1].article.querySelector('.marxy-selected')?.textContent !== was, first);
    const now = await beside();
    await letRest(page);
    await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.contentComplete());
    assert.equal(await beside(), now, 'the key left behind moves nothing in the pane the reader went to');
  });
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await openHeld(page);
    await page.evaluate(() => [...document.querySelectorAll('#doc p')].find((p) => p.textContent.startsWith('Paragraph 1 ')).click());
    await page.keyboard.press('j');
    await letRest(page);
    await until(page, () => (document.querySelector('#doc .marxy-selected')?.textContent ?? '').startsWith('Paragraph 2 '));
  });
});

test('a small file is drawn as it was: no worker is asked for a part of it', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await holdRest(page);
    await page.evaluate(() => window.__marxyHandle.open('/r/small.md'));
    await app.contentComplete();
    assert.equal(await page.evaluate(() => window.__first + window.__held.length), 0);
    assert.equal(await text(page, '#doc h1'), 'Small');
  });
});

// The first line and a key pressed as soon as it shows, on a 1 MB file, in both engines. The limits are far above what
// they take (a quarter and three quarters of a second on the owner's PC): a page that waits for the whole is over them.
for (const [engine, launch] of [['WebKit', launchWebkit], ['Chromium', launchChromiumSkippable]]) {
  test(`a 1 MB file shows its first line, and answers a key, before the rest of it is made (${engine})`, (t) => skippingWithoutChromium(t, async () => {
    const browser = await launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await bootTwoPanes(page, { files: { '/r/home.md': '# Home\n', '/r/large.md': generateLarge(1024 * 1024) }, open: ['/r/home.md'], full: true });
      const seen = await page.evaluate(async () => {
        const { stillArriving } = await import('/src/render/progressive.ts');
        const doc = document.getElementById('doc');
        const frame = () => new Promise((r) => requestAnimationFrame(r));
        const t0 = performance.now();
        const opened = window.__marxyHandle.open('/r/large.md');
        while (doc.childElementCount < 5) await frame();
        const first = performance.now() - t0;
        const arriving = stillArriving(doc);
        const t1 = performance.now();
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ', bubbles: true, cancelable: true }));
        while (!doc.querySelector('.marxy-selected')) await frame();
        const key = performance.now() - t1;
        const answered = stillArriving(doc);
        await opened;
        await window.__marxyHandle.contentComplete();
        return { first, key, arriving, answered, selected: doc.querySelector('.marxy-selected') !== null };
      });
      assert.deepEqual([seen.arriving, seen.answered, seen.selected], [true, true, true], 'the line and the key came before the rest of the page, and the cursor stayed');
      holdBudget(assert, `1 MB Markdown, first line (${engine})`, seen.first, 4000);
      holdBudget(assert, `1 MB Markdown, a key at the first line (${engine})`, seen.key, 2000);
    } finally {
      await browser.close();
    }
  }));
}

// What a reader does with the first screen as soon as it shows, on the same file: each in a page of its own, for what the
// first one waits for is there for the next. `waits`: whether the page's parse was still on its way when it was answered.
for (const [engine, launch] of [['WebKit', launchWebkit], ['Chromium', launchChromiumSkippable]]) {
  test(`a 1 MB file answers a click, the right button and a link to a heading before its parse is in (${engine})`, (t) => skippingWithoutChromium(t, async () => {
    const browser = await launch();
    try {
      const body = Buffer.from(generateLarge(1024 * 1024)).toString('utf8');
      const cut = body.indexOf('\n\n## ', 15_000);
      const large = `# Large\n\nPress here.\n\n[Near](#near-by)\n\n${body.slice(0, cut)}\n\n## Near by\n\nText.${body.slice(cut)}`;
      const seen = [];
      for (const what of ['a click', 'the right button', 'a link to a heading']) {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        await bootTwoPanes(page, { files: { '/r/home.md': '# Home\n', '/r/large.md': large }, open: ['/r/home.md'], full: true });
        const { ms, waits, agent } = await page.evaluate(async (what) => {
          const doc = document.getElementById('doc');
          const frame = () => new Promise((r) => requestAnimationFrame(r));
          const opened = window.__marxyHandle.open('/r/large.md');
          while (doc.childElementCount < 5) await frame();
          const { view } = window.__marxyHandle.panes().panes[0];
          const part = [...doc.querySelectorAll('p')].find((p) => p.textContent === 'Press here.');
          const { left, top } = part.getBoundingClientRect();
          const near = () => {
            const at = [...doc.querySelectorAll('h2')].find((h) => h.textContent === 'Near by')?.getBoundingClientRect().top;
            return at !== undefined && at >= 0 && at < innerHeight;
          };
          const [act, done] = {
            'a click': [() => part.click(), () => part.matches('.marxy-selected')],
            'the right button': [
              () => part.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: left + 9, clientY: top + 9 })),
              () => document.querySelector('[role="menu"]') !== null,
            ],
            'a link to a heading': [() => doc.querySelector('a[href="#near-by"]').click(), near],
          }[what];
          const t0 = performance.now();
          act();
          while (!done()) await frame();
          const ms = performance.now() - t0;
          const waits = view.coming() !== null;
          await opened;
          return { ms, waits, agent: navigator.userAgent };
        }, what);
        if (seen.length === 0) t.diagnostic(agent);
        recordTiming(`1 MB Markdown, ${what} at the first line (${engine})`, ms, 1000);
        seen.push([what, waits]);
        await page.close();
      }
      assert.deepEqual(seen, [['a click', true], ['the right button', true], ['a link to a heading', true]], 'each was answered while the parse was still on its way');
    } finally {
      await browser.close();
    }
  }));
}
