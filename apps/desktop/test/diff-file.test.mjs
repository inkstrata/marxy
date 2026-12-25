// A diff in Read: a .diff or .patch opens in Read, set mono at 16 on 26 exactly as authored. Every `+` line carries
// the added tint and every `-` line the removed one; hunk headers, file headers and `\ No newline at end of file` carry
// neither; copying gives the file's bytes (the markers in column one, CRLF, no newline at the end); a wrapped row hangs
// past the marker column; under forced colours added and removed rows differ by border style; Source shows the bytes.
// The last test opens a 10 MB diff and records the time to first text (commitment 5). WebKit, over the shipped skeleton
// and the memory shell, as log.test.mjs runs.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test as nodeTest } from 'node:test';
import { bootTwoPanes, harnessBase, routeSkeleton } from './support/two-pane.mjs';
import { openBrowser, recordTiming, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 240_000 }, fn);

const fixture = readFileSync(new URL('../../../fixtures/corpus/36-change.diff', import.meta.url), 'utf8');
const fixtureLines = fixture.replace(/\n$/, '').split('\n');
assert.ok(fixture.endsWith('No newline at end of file\n'));
// CRLF, a tab in a context line, and a last line with no newline.
const crlf = '--- a/x.txt\r\n+++ b/x.txt\r\n@@ -1,3 +1,3 @@\r\n keep\r\n-gone\r\n+here\r\n \tindented\r\n\\ No newline at end of file';
const files = { '/r/change.diff': fixture, '/r/fix.patch': crlf, '/r/note.md': '# Note\n\nSome words to read.\n' };

async function withPage(fn, { width = 1280, height = 900 } = {}) {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    await fn(page);
  } finally {
    await browser.close();
  }
}

const modifier = (page) => page.evaluate(() => (navigator.platform === 'MacIntel' ? 'Meta' : 'Control'));
const copied = (page) =>
  page.evaluate(() => {
    const call = window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1);
    return call ? new TextDecoder().decode(call.args[0].find((r) => r.type === 'public.utf8-plain-text').bytes) : null;
  });
const ready = (page) =>
  page.waitForFunction(() => {
    const code = document.querySelector('#doc pre.language-diff > code');
    return code !== null && code.dataset.marxyDone === 'highlight';
  }, null, { timeout: 15_000 });

/** The page's lines of the diff: text with the markers' labels removed, and the line's classes. */
const PAGE_LINES = `
  window.__lines = () => [...document.querySelectorAll('#doc pre.language-diff > code > .marxy-line')].map((el) => {
    const copy = el.cloneNode(true);
    for (const g of copy.querySelectorAll('.marxy-invisible-glyph')) g.remove();
    return { text: copy.textContent.replace(/\\n$/, ''), cls: [...el.classList] };
  });
`;

test('a .diff opens in Read, as a diff: no editor, no heading, mono 16 on 26', () =>
  withPage(async (page) => {
    await bootTwoPanes(page, { files, open: ['/r/change.diff'] });
    await ready(page);
    const seen = await page.evaluate(() => {
      const code = document.querySelector('#doc pre.language-diff > code');
      const style = getComputedStyle(code);
      return {
        mode: window.__marxyHandle.panes().focused.view.mode,
        kind: document.querySelector('section.marxy-pane').getAttribute('data-marxy-kind'),
        editor: document.querySelector('.cm-editor') !== null && document.querySelector('.cm-editor').getClientRects().length > 0,
        headings: document.querySelectorAll('#doc h1, #doc h2, #doc h3').length,
        size: style.fontSize,
        lineHeight: style.lineHeight,
        family: style.fontFamily,
      };
    });
    assert.equal(seen.mode, 'rendered', 'a diff opens in Read');
    assert.equal(seen.kind, 'diff');
    assert.equal(seen.editor, false);
    assert.equal(seen.headings, 0, 'a `+` or `-` or `#` line is never a heading');
    assert.equal(seen.size, '16px', 'mono at 16');
    assert.equal(seen.lineHeight, '26px', 'on 26');
    assert.match(seen.family, /mono/i);
  }));

test('a .patch opens in Read too', () =>
  withPage(async (page) => {
    await bootTwoPanes(page, { files, open: ['/r/fix.patch'] });
    await ready(page);
    const mode = await page.evaluate(() => window.__marxyHandle.panes().focused.view.mode);
    assert.equal(mode, 'rendered');
  }));

test('every + line has the added tint, every - line the removed one, and a header, a hunk header, a context line and the no-newline note have neither', () =>
  withPage(async (page) => {
    await bootTwoPanes(page, { files, open: ['/r/change.diff'] });
    await ready(page);
    await page.evaluate(PAGE_LINES);
    const lines = await page.evaluate(() => window.__lines());
    assert.deepEqual(lines.map((l) => l.text), fixtureLines, 'every line of the file, in order, once');
    const expected = (t) =>
      t.startsWith('@@') || t.startsWith('+++') || t.startsWith('---') || t.startsWith('\\') ? null : t.startsWith('+') ? 'marxy-diff-add' : t.startsWith('-') ? 'marxy-diff-del' : null;
    let adds = 0;
    let dels = 0;
    for (const l of lines) {
      const tint = l.cls.filter((c) => c === 'marxy-diff-add' || c === 'marxy-diff-del');
      assert.deepEqual(tint, expected(l.text) === null ? [] : [expected(l.text)], JSON.stringify(l.text));
      if (tint[0] === 'marxy-diff-add') adds++;
      if (tint[0] === 'marxy-diff-del') dels++;
    }
    const authored = (c) => fixtureLines.filter((t) => t.startsWith(c) && !t.startsWith(c.repeat(3))).length;
    assert.equal(adds, authored('+'));
    assert.equal(dels, authored('-'));
    assert.deepEqual([adds, dels], [6, 3], 'six added and three removed lines in the fixture');
    const hunks = lines.filter((l) => l.text.startsWith('@@'));
    assert.equal(hunks.length, 3);
    for (const h of hunks) assert.deepEqual(h.cls.filter((c) => c.startsWith('marxy-diff')), []);
    // The tints are the theme's, and differ from the ground and from each other.
    const colours = await page.evaluate(() => {
      const bg = (sel) => getComputedStyle(document.querySelector(sel)).backgroundColor;
      return { add: bg('#doc .marxy-diff-add'), del: bg('#doc .marxy-diff-del'), plain: getComputedStyle(document.querySelector('#doc pre.language-diff')).backgroundColor };
    });
    assert.notEqual(colours.add, colours.del);
    assert.notEqual(colours.add, colours.plain);
    assert.notEqual(colours.del, colours.plain);
    // The plus and minus stay in the text: the page shows the marker in column one of every line.
    const firstChars = await page.evaluate(() => [...document.querySelectorAll('#doc .marxy-diff-add, #doc .marxy-diff-del')].map((el) => el.textContent[0]));
    assert.ok(firstChars.every((c) => c === '+' || c === '-'));
  }));

test('copying all of Read gives the file: markers in column one and the no-newline note', () =>
  withPage(async (page) => {
    await bootTwoPanes(page, { files, open: ['/r/change.diff'] });
    await ready(page);
    const key = await modifier(page);
    await page.locator('#doc pre').first().click();
    await page.keyboard.press(`${key}+KeyA`);
    await page.keyboard.press(`${key}+KeyC`);
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    const text = await copied(page);
    assert.equal(text.length, fixture.length);
    assert.ok(text === fixture, 'the clipboard holds the file');
  }));

test('copying a hunk returns its bytes exactly', () =>
  withPage(async (page) => {
    await bootTwoPanes(page, { files, open: ['/r/change.diff'] });
    await ready(page);
    // The second hunk: from its `@@` line to the end of its last line.
    const from = fixtureLines.findIndex((l) => l.startsWith('@@ -24'));
    const to = fixtureLines.findIndex((l, i) => i > from && l.startsWith('diff --git')) - 1;
    const expected = fixtureLines.slice(from, to + 1).join('\n');
    assert.ok(expected.includes('\n+// A whisper'), 'the hunk has added lines');
    await page.evaluate(({ from, to }) => {
      const lines = [...document.querySelectorAll('#doc pre.language-diff > code > .marxy-line')];
      const range = document.createRange();
      range.setStart(lines[from], 0);
      const last = lines[to];
      range.setEnd(last, last.childNodes.length);
      // The line's own newline is not part of what is copied.
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }, { from, to });
    // A selection made by script is the reader's once its selectionchange has been heard: a drag is recorded at its
    // pointer-up and a keyboard selection on its next key, neither of which a script makes.
    await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.kind === 'text');
    const key = await modifier(page);
    await page.keyboard.press(`${key}+KeyC`);
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    const text = await copied(page);
    assert.equal(text.replace(/\n$/, ''), expected, 'the hunk, marker for marker');
  }));

test('copying a CRLF patch gives its CRLF, the tab and the note with no newline after it', () =>
  withPage(async (page) => {
    await bootTwoPanes(page, { files, open: ['/r/fix.patch'] });
    await ready(page);
    const key = await modifier(page);
    await page.locator('#doc pre').first().click();
    await page.keyboard.press(`${key}+KeyA`);
    await page.keyboard.press(`${key}+KeyC`);
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    const text = await copied(page);
    assert.equal(JSON.stringify(text), JSON.stringify(crlf), 'the clipboard holds the bytes, \\r\\n and all');
  }));

test('a wrapped + row hangs: its second row starts 2ch right of the marker, past the marker column', () =>
  withPage(async (page) => {
    await bootTwoPanes(page, { files, open: ['/r/change.diff'] });
    await ready(page);
    const rows = await page.evaluate(() => {
      const line = [...document.querySelectorAll('#doc .marxy-diff-add')].find((el) => el.textContent.includes('A whisper is a shout'));
      const ch = (() => {
        const probe = document.createElement('span');
        probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
        probe.textContent = '0'.repeat(100);
        line.append(probe);
        const w = probe.getBoundingClientRect().width / 100;
        probe.remove();
        return w;
      })();
      const range = document.createRange();
      range.selectNodeContents(line);
      const byTop = new Map();
      for (const r of range.getClientRects()) {
        if (r.width === 0) continue;
        const key = Math.round(r.top);
        byTop.set(key, Math.min(byTop.get(key) ?? Infinity, r.left));
      }
      return { lefts: [...byTop.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]), ch, left: line.getBoundingClientRect().left, text: line.textContent.length };
    });
    assert.ok(rows.lefts.length >= 2, `the added line wraps in a 1280 px window (${rows.lefts.length} row)`);
    assert.ok(rows.lefts[1] >= rows.lefts[0] + 2 * rows.ch - 0.6, `the second row starts at ${rows.lefts[1]}; the first starts at ${rows.lefts[0]} and the hang is 2ch (${rows.ch} px each)`);
  }));

test('under forced colours added and removed rows differ by border style', () =>
  withPage(async (page) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await bootTwoPanes(page, { files, open: ['/r/change.diff'] });
    await ready(page);
    const seen = await page.evaluate(() => {
      const style = (sel) => getComputedStyle(document.querySelector(sel));
      return { add: style('#doc .marxy-diff-add').borderInlineStartStyle, del: style('#doc .marxy-diff-del').borderInlineStartStyle, none: style('#doc pre.language-diff > code > .marxy-line:not(.marxy-diff-add):not(.marxy-diff-del)').borderInlineStartStyle };
    });
    assert.equal(seen.add, 'solid');
    assert.equal(seen.del, 'dashed');
    assert.equal(seen.none, 'none');
  }));

test('Source shows the diff exactly, and the bytes are unchanged by looking', () =>
  withPage(async (page) => {
    await bootTwoPanes(page, { files, open: ['/r/fix.patch'] });
    await ready(page);
    await page.evaluate(async () => {
      const { buildAppContext } = await import('/src/selection/bind.ts');
      const handle = window.__marxyHandle;
      await handle.commands().find((c) => c.id === 'view.mode-source').run(buildAppContext(handle));
    });
    await page.waitForSelector('.cm-content', { timeout: 10_000 });
    const seen = await page.evaluate(() => ({
      mode: window.__marxyHandle.panes().focused.view.mode,
      text: window.__marxyHandle.panes().focused.view.store().text?.() ?? null,
      cm: document.querySelector('.cm-content').textContent,
    }));
    assert.equal(seen.mode, 'source');
    assert.equal(seen.cm.replace(/\r/g, ''), crlf.replace(/\r/g, '').replace(/\n/g, ''), 'Source shows every line, markers included');
  }));

// A diff of tens of megabytes: first text does not wait for the rest.
const LARGE_SOURCE = `
  window.__makeDiff = (mb) => {
    const parts = [];
    let bytes = 0;
    let n = 0;
    while (bytes < mb * 1024 * 1024) {
      const head = 'diff --git a/src/f' + n + '.ts b/src/f' + n + '.ts\\nindex 3f1c2aa..9b7d0e4 100644\\n--- a/src/f' + n + '.ts\\n+++ b/src/f' + n + '.ts\\n@@ -1,6 +1,7 @@ export function f' + n + '() {\\n';
      let body = '';
      for (let i = 0; i < 4; i++) body += ' const keep' + i + ' = ' + (n + i) + ';\\n';
      body += '-  return ' + n + ';\\n+  const next = ' + n + ' + 1;\\n+  return next;\\n }\\n';
      parts.push(head + body);
      bytes += head.length + body.length;
      n++;
    }
    return new TextEncoder().encode(parts.join(''));
  };
  // One new file, one hunk: every line is added, so there is no header to cut a piece at.
  window.__makeOneHunk = (mb) => {
    const rows = [];
    let bytes = 0;
    let n = 0;
    while (bytes < mb * 1024 * 1024) {
      const row = '+line ' + n + ' of a new file, long enough to be a real line of text ' + (n % 97);
      rows.push(row);
      bytes += row.length + 1;
      n++;
    }
    return new TextEncoder().encode('diff --git a/new.txt b/new.txt\\nnew file mode 100644\\n--- /dev/null\\n+++ b/new.txt\\n@@ -0,0 +1,' + n + ' @@\\n' + rows.join('\\n') + '\\n');
  };
`;

for (const shape of ['many files', 'one hunk']) test(`a diff of ${process.env.MARXY_DIFF_MB ?? 10} MB, ${shape}: first text does not wait for the last chunk`, () =>
  withPage(async (page) => {
    const mb = Number(process.env.MARXY_DIFF_MB ?? 10);
    const base = await harnessBase();
    await routeSkeleton(page, base);
    await page.goto(`${base}app.html`);
    await page.waitForFunction(() => typeof window.marxyApp?.start === 'function');
    await page.evaluate(LARGE_SOURCE);
    const size = await page.evaluate(async ({ size, shape }) => {
      const bytes = shape === 'one hunk' ? window.__makeOneHunk(size) : window.__makeDiff(size);
      const { createMemoryShell } = await import('/src/shell/memory.ts');
      const { startApp } = await import('/src/app.ts');
      const shell = createMemoryShell({ '/r/big.diff': bytes });
      const mark = shell.mark.bind(shell);
      const began = performance.now();
      window.__firstText = null;
      shell.mark = async (name, t, data) => {
        if (name === 'first_text') {
          window.__firstText = performance.now() - began;
          window.__piecesAtFirstText = document.querySelectorAll('#doc pre.language-diff').length;
        }
        return mark(name, t, data);
      };
      const handle = await startApp(shell, { argv: ['/r/big.diff'] });
      await handle.ready;
      window.__marxyHandle = handle;
      return { bytes: bytes.length, lines: bytes.reduce((n, b) => n + (b === 10 ? 1 : 0), 0) };
    }, { size: mb, shape });
    await page.waitForFunction(() => window.__firstText !== null, null, { timeout: 120_000 });
    const first = await page.evaluate(() => ({ at: window.__firstText, pieces: window.__piecesAtFirstText, total: window.__marxyHandle.panes().focused.view.document().ast.children.length }));
    console.log(`# diff ${mb} MB (${size.bytes} bytes, ${size.lines} lines, ${first.total} pieces): first text ${first.at.toFixed(0)} ms with ${first.pieces} pieces in the page`);
    assert.ok(first.pieces > 0, 'there is text at first text');
    assert.ok(first.pieces < first.total, `first text holds ${first.pieces} of ${first.total} pieces: it did not wait for the last chunk`);
    assert.ok(first.total > 1, 'more than one piece');
    // That first text came before the last chunk is the piece count above; how long it took is recorded.
    recordTiming(`diff ${mb} MB first text`, first.at);
    if (shape === 'one hunk') {
      // The second piece begins inside the hunk: its first line is an added line, tinted because the state was carried over.
      await page.evaluate(() => window.__marxyHandle.contentComplete());
      await page.evaluate(() => document.querySelectorAll('#doc pre.language-diff')[1].scrollIntoView());
      await page.waitForFunction(() => {
        const pre = document.querySelectorAll('#doc pre.language-diff')[1];
        return pre?.querySelector('code')?.dataset.marxyDone !== undefined;
      }, null, { timeout: 60_000 });
      const second = await page.evaluate(() => {
        const line = document.querySelectorAll('#doc pre.language-diff')[1].querySelector('code > .marxy-line');
        return { text: line.textContent.slice(0, 5), cls: [...line.classList] };
      });
      assert.equal(second.text, '+line');
      assert.ok(second.cls.includes('marxy-diff-add'), 'a piece that begins inside a hunk is tinted');
    }
  }));

test('the changed words of one diff are looked for in bounded work, the short runs first: a change below long rewritten lines is marked, the longest run stands whole', () =>
  withPage(async (page) => {
    // Forty lines of two hundred words against one with none of them, five times: more than one diff is given.
    const line = (from, step) => Array.from({ length: 200 }, (_, i) => String.fromCharCode(from + ((i * step) % 13))).join(' ');
    const heavy = [...Array.from({ length: 40 }, (_, j) => `-${line(97, j + 1)}`), `+${line(110, 1)}`, ' kept'];
    const small = (a, b) => [`-The ${a} sat on the mat.`, `+The ${b} sat on the mat.`, ' kept'];
    // Larger still, though each of its lines has only a word changed.
    const longest = [...Array.from({ length: 4 }, (_, j) => `-was ${line(97, j + 1)}`.repeat(4)), ...Array.from({ length: 24 }, (_, j) => `+now ${line(97, j + 1)}`.repeat(4)), ' kept'];
    const fence = ['@@ -1 +1 @@', ...longest, ...small('cat', 'dog'), ...Array.from({ length: 5 }, () => heavy).flat(), ...small('fox', 'hen')];
    await bootTwoPanes(page, { files: { '/r/long.md': `# Long\n\n\`\`\`diff\n${fence.join('\n')}\n\`\`\`\n` }, open: ['/r/long.md'] });
    await ready(page);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.marxy-diff-del-word, .marxy-diff-add-word')].map((e) => e.textContent)), ['cat', 'dog', 'fox', 'hen']);
  }));

test('a hunk is read by its counts: removed `---` and `-- sql`, added `++x`, a signature untinted, across a piece boundary', () =>
  withPage(async (page) => {
    const filler = Array.from({ length: 300 }, (_, i) => ` context ${i}`).join('\n');
    const text = `From abc Mon Sep 17 00:00:00 2001\nSubject: [PATCH] x\n---\n a | 2 +-\n\ndiff --git a/a.md b/a.md\n--- a/a.md\n+++ b/a.md\n@@ -1,303 +1,303 @@\n${filler}\n----\n--- a rule\n-- sql comment\n+++x\n++y\n+z\n-- \n2.44.0\n`;
    // Old: 300 context and three removed; new: 300 context and three added.
    await bootTwoPanes(page, { files: { '/r/p.patch': text }, open: ['/r/p.patch'] });
    await ready(page);
    // Two pieces; the second is given its lines when it is near the reader, so bring it near.
    await page.evaluate(() => document.querySelectorAll('#doc pre.language-diff')[1]?.scrollIntoView());
    await page.waitForFunction(() => [...document.querySelectorAll('#doc pre.language-diff > code')].length >= 2 && [...document.querySelectorAll('#doc pre.language-diff > code')].every((c) => c.dataset.marxyDone !== undefined), null, { timeout: 15_000 });
    await page.evaluate(PAGE_LINES);
    const lines = await page.evaluate(() => window.__lines());
    const tint = (t) => lines.find((l) => l.text === t)?.cls.find((c) => c.startsWith('marxy-diff-'));
    assert.equal(tint('----'), 'marxy-diff-del');
    assert.equal(tint('--- a rule'), 'marxy-diff-del');
    assert.equal(tint('-- sql comment'), 'marxy-diff-del');
    assert.equal(tint('+++x'), 'marxy-diff-add');
    assert.equal(tint('++y'), 'marxy-diff-add');
    assert.equal(tint('+z'), 'marxy-diff-add');
    assert.equal(tint('-- '), undefined, 'the format-patch signature is not a removal');
    assert.equal(tint('--- a/a.md'), undefined);
    assert.equal(tint('---'), undefined, 'the separator of the email is plain');
    assert.equal(lines.filter((l) => l.text === ' context 299').length, 1);
  }));
