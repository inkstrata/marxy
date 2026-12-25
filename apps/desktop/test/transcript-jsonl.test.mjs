// A JSONL agent session read as a conversation: the corpus session opens in Read as turns, under a
// `[[kind]]` rule or, since every .jsonl is read, in a folder no rule names. ⌘E shows Source at the line Read was
// on and back. *Only you* hides the assistant's turns and says how many; *Collapse tools* folds the tool calls into one
// line a run; a turn's ⌘C is its text without its label; a tool's ⌘C its whole output; a drag copies what it shows, an
// invisible's character and not its label. Nothing in the view reaches an operation, and nothing is written. A rule's
// read decides any file's mode. The first paint of a large session, an append to it and the marking of late rows are in
// transcript-lite.test.mjs, on the pull-request path. WebKit, over the shipped skeleton and the memory shell.
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as nodeTest } from 'node:test';
import { valueImportSpecs } from '../../../scripts/lib/imports.mjs';
import { bootTwoPanes } from './support/two-pane.mjs';
import { frames, openBrowser, present, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 240_000 }, fn);

const SESSION = readFileSync(new URL('../../../fixtures/corpus/40-session.jsonl', import.meta.url), 'utf8');
const RULE = '[[kind]]\nglob = "/s/**"\nis = "transcript"\nread = true\n';
const line = (o) => JSON.stringify(o);
/** A session long enough to scroll: 60 exchanges, each a prompt, a reply with a tool call, and its result. */
const LONG = Array.from({ length: 60 }, (_, i) => [
  line({ type: 'user', message: { role: 'user', content: `Prompt number ${i + 1}: what does step ${i + 1} do?` } }),
  line({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: `Step ${i + 1} reads the file.\n\nIt then writes **${i + 1}** lines of output and stops.` }, { type: 'tool_use', id: `t${i}`, name: 'Bash', input: { command: `run --step ${i + 1}` } }] } }),
  line({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `t${i}`, content: `ok ${i + 1}\ndone` }] } }),
].join('\n')).join('\n') + '\n';
const at = (time, o) => line({ ...o, timestamp: `2026-12-24T${time}.000Z`, sessionId: 's' });
const said = (id, time, content, output) => at(time, { type: 'assistant', message: { id, role: 'assistant', model: 'model-a', content, usage: { input_tokens: 4, cache_creation_input_tokens: 1000, cache_read_input_tokens: 20000, output_tokens: output } } });
const LONG_NAME = 'mcp__a_server_with_a_long_name__and_a_tool_with_a_longer_one';
/** A session as tools write one today: bookkeeping, a file given with the prompt, thinking kept as a signature alone, and one message over three lines. */
const TODAY = [
  line({ type: 'permission-mode', permissionMode: 'default', sessionId: 's' }),
  at('09:00:00', { type: 'user', message: { role: 'user', content: 'Read the plan and say what is left.' } }),
  at('09:00:00', { type: 'attachment', attachment: { type: 'file', filename: '/Users/ada/notes/plan.md', displayPath: 'notes/plan.md', content: { type: 'text', file: { filePath: '/Users/ada/notes/plan.md', content: '- [x] parse\n- [ ] draw\n', numLines: 2 } } } }),
  at('09:00:00', { type: 'attachment', attachment: { type: 'skill_listing', content: 'a list the reader never asked for' } }),
  line({ type: 'file-history-delta', sessionId: 's' }),
  said('m1', '09:00:04', [{ type: 'thinking', thinking: '', signature: 'sig' }], 1),
  said('m1', '09:00:05', [{ type: 'text', text: 'One thing is left: **draw**.' }], 30),
  said('m1', '09:00:06', [{ type: 'tool_use', id: 't1', name: LONG_NAME, input: { path: 'notes/plan.md, with more words than a narrow row has room for' } }], 80),
  at('09:00:07', { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }] } }),
  said('m2', '11:30:00', [{ type: 'text', text: 'Done.' }], 5),
  line({ type: 'last-prompt', lastPrompt: 'Read the plan and say what is left.', sessionId: 's' }),
  line({ type: 'agent-name', agentName: 'reader', sessionId: 's' }),
].join('\n') + '\n';
/** A prompt typed between a call and its result. */
const MEANWHILE = [
  line({ type: 'user', message: { role: 'user', content: 'Go.' } }),
  line({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Reading it.' }, { type: 'tool_use', id: 'c1', name: 'Read', input: {} }] } }),
  line({ type: 'attachment', attachment: { type: 'queued_command', prompt: 'Not that one.', commandMode: 'prompt' } }),
  line({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'c1', content: 'ok' }] } }),
].join('\n') + '\n';
const files = {
  '/s/today.jsonl': TODAY,
  '/s/meanwhile.jsonl': MEANWHILE,
  '/ruled/tool.py': 'print("a code file a rule reads")\n',
  '/kept/today.jsonl': TODAY,
  '/kept/notes.md': '# Notes\n\nA Markdown file a rule keeps in Source.\n',
  '/s/40-session.jsonl': SESSION,
  '/s/long.jsonl': LONG,
  '/r/40-session.jsonl': SESSION,
  '/r/runs.jsonl': `${line({ at: '07:00', files: 1204, ok: true })}\n${line({ at: '08:00', files: 1210, ok: true })}\n${line({ at: '09:00', files: 1188, ok: false })}\n`,
  '/config': `${RULE}\n[[kind]]\nglob = "/ruled/**"\nis = "code"\nread = true\n\n[[kind]]\nglob = "/kept/*.jsonl"\nis = "transcript"\nread = false\n\n[[kind]]\nglob = "/kept/**"\nis = "notes"\nread = false\n`,
};

async function withPage(fn, open = ['/s/40-session.jsonl'], { width = 1440, height = 900, guard = false } = {}) {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    await bootTwoPanes(page, { files, open, guard });
    await waitView(page);
    await fn(page);
  } finally {
    await browser.close();
  }
}

const waitView = (page) => page.waitForFunction(() => {
  const pane = window.__marxyHandle?.panes().focused;
  return pane && (pane.view.mode === 'source' || pane.parts.article.querySelector('[data-marxy-derived]') !== null);
});
const settled = (page) => page.evaluate(async () => {
  const { transcriptIn } = await import('/src/kinds/transcript-view.ts');
  await transcriptIn(window.__marxyHandle.panes().focused.parts.article)?.settled();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
});
const state = (page) => page.evaluate(async () => {
  const { transcriptIn } = await import('/src/kinds/transcript-view.ts');
  return transcriptIn(window.__marxyHandle.panes().focused.parts.article)?.state() ?? null;
});
const openFile = async (page, path) => {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await waitView(page);
};
const copied = (page) => page.evaluate(() => {
  const call = window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1);
  return call ? new TextDecoder().decode(call.args[0].find((r) => r.type === 'public.utf8-plain-text').bytes) : null;
});
const copies = (page) => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length);
const run = (page, id) => page.evaluate(async (command) => {
  const { buildAppContext } = await import('/src/selection/bind.ts');
  const handle = window.__marxyHandle;
  await handle.commands().find((c) => c.id === command).run(buildAppContext(handle));
}, id);
const mod = (page) => page.evaluate(() => (navigator.platform === 'MacIntel' ? 'Meta' : 'Control'));
/** Writes that reached a session (`/s/` or `/r/`): the app's own state files are not the reader's documents. */
const writes = (page) => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => /^write/.test(c.method) && /^\/(?:s|r|ruled|kept)\//.test(String(c.args[0]))).length);
/** The 1-based line of byte `at` in the focused document. */
const lineOf = (page, at) => page.evaluate((b) => {
  const bytes = window.__marxyHandle.panes().focused.view.store().snapshot().buffer.bytes;
  let n = 1;
  for (let i = 0; i < b; i++) if (bytes[i] === 10) n++;
  return n;
}, at);
const modeNow = (page) => page.evaluate(() => window.__marxyHandle.panes().focused.view.mode);

// the view loads on demand. No module the app loads before first text reaches it, or the deriver, by a static import.
nodeTest('nothing on the way to first text imports the transcript view or the deriver statically', () => {
  const repo = fileURLToPath(new URL('../../../', import.meta.url));
  const resolveSpec = (from, spec) => {
    const base = spec.startsWith('@marxy/core/') ? join(repo, 'packages/core', spec.slice('@marxy/core/'.length)) : spec.startsWith('.') ? join(dirname(from), spec) : null;
    if (base === null) return null;
    return [base, `${base}.ts`, join(base, 'index.ts')].find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
  };
  const seen = new Set();
  const queue = [join(repo, 'apps/desktop/src/main.ts')];
  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const spec of valueImportSpecs(readFileSync(file, 'utf8'), file)) {
      const next = resolveSpec(file, spec);
      if (next) queue.push(next);
    }
  }
  // Written with `/` on every platform, so the names below compare as written.
  const reached = [...seen].map((f) => f.slice(repo.length).replaceAll('\\', '/'));
  assert.ok(reached.includes('apps/desktop/src/view/rendered-view.ts') && reached.length > 100, `the walk reached the app (${reached.length} modules)`);
  assert.deepEqual(reached.filter((f) => f === 'apps/desktop/src/kinds/transcript-view.ts' || f.startsWith('packages/core/src/derive/')), []);
});

test('the session opens in Read as turns, with a [[kind]] rule or without; JSON Lines that are not a session read as records', () =>
  withPage(async (page) => {
    await settled(page);
    assert.equal(await modeNow(page), 'rendered');
    const seen = await page.evaluate(() => {
      const article = window.__marxyHandle.panes().focused.parts.article;
      const root = article.querySelector('[data-marxy-derived="jsonl-transcript"]');
      return {
        kind: article.closest('section.marxy-pane').getAttribute('data-marxy-kind'),
        turns: [...root.querySelectorAll('.marxy-turn')].map((t) => t.getAttribute('data-marxy-turn')),
        labels: [...root.querySelectorAll('.marxy-turn > [data-marxy-speaker]')].map((h) => h.textContent),
        head: root.querySelector('.marxy-transcript-head').textContent,
        tools: [...root.querySelectorAll('.marxy-tool .marxy-tool-line')].map((b) => [b.querySelector('.marxy-tool-name').textContent, b.querySelector('.marxy-tool-size').textContent, b.getAttribute('aria-expanded')]),
        thinking: root.querySelector('.marxy-thinking .marxy-tool-line').textContent,
        unreadable: root.querySelector('.marxy-unreadable .marxy-tool-line').textContent,
        pending: root.querySelector('.marxy-pending').textContent,
        bidi: root.querySelectorAll('.marxy-invisible-bidi').length,
        esc: root.querySelectorAll('.marxy-invisible-esc').length,
        surrogate: root.querySelector('.marxy-derived-replaced')?.getAttribute('title') ?? null,
        text: root.innerText,
        provenance: [...root.querySelectorAll('.marxy-turn')].every((t) => /^\d+$/.test(t.getAttribute('data-marxy-s') ?? '')),
      };
    });
    assert.equal(seen.kind, 'transcript');
    assert.deepEqual(seen.turns, ['you', 'agent', 'you', 'agent', 'you', 'agent']);
    assert.deepEqual(seen.labels, ['You', 'Assistant', 'You', 'Assistant', 'You', 'Assistant']);
    assert.match(seen.head, /^Derived from 18 lines of JSONL · 5 not shown · 1 of unknown type · 1 unreadable line · Source (⌘E|Ctrl\+E)$/);
    assert.deepEqual(seen.tools, [['Tool · Bash', '4 lines', 'false'], ['Tool · Edit', '1 line · 1 value not shown', 'false']], 'each tool one line at rest: its name, its result\'s length, and what it does not show');
    assert.match(seen.text, /1 value not shown: image · line 9/, 'the prompt\'s image is counted where it was, a Jump to source');
    assert.equal(seen.thinking, 'Thinking · 12 words');
    assert.equal(seen.unreadable, 'Unreadable line 12');
    assert.equal(seen.pending, 'Still being written · line 18');
    assert.equal(seen.bidi, 1, 'the escaped U+202E is drawn as its marker');
    assert.ok(seen.surrogate?.includes('lone surrogate'), 'the lone surrogate is marked');
    assert.ok(seen.provenance, 'every turn carries its file offset');
    for (const meta of ['model-name-x', '00000000-0000-4000-8000-000000000001', '0.0123', '2026-10-07T15', 'costUSD', 'input_tokens']) {
      assert.equal(seen.text.includes(meta), false, `the page shows ${meta}`);
    }
    // Any .jsonl opens in Read, so a folder no rule names reads it too: these bytes as turns,
    // because their lines name roles and the kind is found from them; JSON Lines that name none as a table of records.
    await openFile(page, '/r/40-session.jsonl');
    await settled(page);
    assert.equal(await modeNow(page), 'rendered');
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.host.getAttribute('data-marxy-kind')), 'transcript');
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.parts.article.querySelectorAll('[data-marxy-derived="jsonl-transcript"] .marxy-turn').length), 6);
    await page.evaluate(() => window.__marxyHandle.open('/r/runs.jsonl'));
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.parts.article.querySelector('[data-marxy-reading]') !== null);
    assert.equal(await modeNow(page), 'rendered');
    const records = await page.evaluate(() => {
      const article = window.__marxyHandle.panes().focused.parts.article;
      return {
        reading: article.querySelector('[data-marxy-reading]').getAttribute('data-marxy-reading'),
        derived: article.querySelector('[data-marxy-derived]') !== null,
        columns: [...article.querySelectorAll('.marxy-reading-table thead th')].map((th) => th.textContent.trim()),
        rows: article.querySelectorAll('.marxy-reading-table tbody tr').length,
      };
    });
    assert.deepEqual(records, { reading: 'records', derived: false, columns: ['at', 'files', 'ok'], rows: 3 });
    assert.equal(await writes(page), 0);
  }));

test('⌘E shows Source at the line Read was on, and Read again at that line', () =>
  withPage(async (page) => {
    await settled(page);
    // Scroll so a turn well down the session is on the reading line.
    const target = await page.evaluate(() => {
      const pane = window.__marxyHandle.panes().focused;
      const turns = pane.parts.article.querySelectorAll('.marxy-turn');
      const turn = turns[61];
      const top = turn.getBoundingClientRect().top + pane.view.scroller.scrollTop - pane.view.scroller.clientHeight * 0.4 + 4;
      pane.view.scroller.scrollTop = top;
      return Number(turn.querySelector('[data-marxy-s]').getAttribute('data-marxy-s'));
    });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const readAt = await page.evaluate(() => window.__marxyHandle.panes().focused.view.position().byteOffset);
    const want = await lineOf(page, target);
    assert.equal(await lineOf(page, readAt), want, 'Read\'s place is the line of the turn on the reading line');
    await page.keyboard.press(`${await mod(page)}+KeyE`);
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.view.mode === 'source');
    await present(page, '.cm-content');
    await frames(page, 4);
    const sourceAt = await page.evaluate(() => window.__marxyHandle.panes().focused.view.sourcePosition().byteOffset);
    assert.equal(await lineOf(page, sourceAt), want, 'Source is at the same line');
    await page.keyboard.press(`${await mod(page)}+KeyE`);
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.view.mode === 'rendered');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const backAt = await page.evaluate(() => window.__marxyHandle.panes().focused.view.position().byteOffset);
    assert.equal(await lineOf(page, backAt), want, 'and Read is back on it');
    assert.ok(await page.evaluate(() => window.__marxyHandle.panes().focused.parts.article.querySelector('[data-marxy-derived]') !== null));
    assert.equal(await writes(page), 0);
  }, ['/s/long.jsonl']));

test('Only you hides the assistant\'s turns and says how many; Collapse tools folds each run of calls into a line; both undo', () =>
  withPage(async (page) => {
    await settled(page);
    await page.evaluate(() => window.__marxyHandle.frame().unfold());
    // There is no strip: the filters are the transcript's commands, offered while one is shown.
    const offered = await page.evaluate(async () => {
      const { buildAppContext } = await import('/src/selection/bind.ts');
      const handle = window.__marxyHandle;
      const ctx = buildAppContext(handle);
      return handle.commands().filter((c) => c.id.startsWith('transcript.') && c.when(ctx)).map((c) => c.title);
    });
    assert.deepEqual(offered.filter((t) => /Collapse tools|Only you|Only assistant/.test(t)).sort(), ['Collapse tools', 'Only assistant', 'Only you']);
    const look = () => page.evaluate(() => {
      const root = window.__marxyHandle.panes().focused.parts.article.querySelector('[data-marxy-derived]');
      return {
        shown: [...root.querySelectorAll('.marxy-turn')].filter((t) => !t.hidden).map((t) => t.getAttribute('data-marxy-turn')),
        runs: [...root.querySelectorAll('.marxy-transcript-hidden-run')].map((p) => p.textContent),
        tools: [...root.querySelectorAll('.marxy-tool')].filter((t) => !t.hidden && t.getClientRects().length > 0).length,
      };
    });
    await run(page, 'transcript.only-you');
    let seen = await look();
    assert.deepEqual(seen.shown, ['you', 'you', 'you']);
    assert.deepEqual(seen.runs, ['1 turn from the assistant hidden', '1 turn from the assistant hidden', '1 turn from the assistant hidden']);
    assert.equal((await state(page)).hiddenTurns, 3);
    await run(page, 'transcript.only-you');
    seen = await look();
    assert.equal(seen.shown.length, 6);
    assert.deepEqual(seen.runs, []);
    await run(page, 'transcript.only-assistant');
    assert.deepEqual((await look()).shown, ['agent', 'agent', 'agent']);
    await run(page, 'transcript.only-assistant');
    await run(page, 'transcript.collapse-tools');
    seen = await look();
    assert.equal(seen.tools, 0);
    assert.deepEqual(seen.runs, ['1 tool call collapsed: Bash', '1 tool call collapsed: Edit']);
    await run(page, 'transcript.collapse-tools');
    assert.equal((await look()).tools, 2);
    assert.equal(await writes(page), 0);
  }));

test('Only you keeps a prompt typed while the agent worked, though it stands in the agent\'s turn', () =>
  withPage(async (page) => {
    await settled(page);
    const look = () => page.evaluate(() => {
      const root = window.__marxyHandle.panes().focused.parts.article.querySelector('[data-marxy-derived]');
      return [...root.children].slice(1).map((el) => el.innerText.replace(/\s+/g, ' ').trim()).filter((t) => t !== '');
    });
    const all = await look();
    await run(page, 'transcript.only-you');
    const seen = await look();
    assert.equal(seen.length, 3, JSON.stringify(seen));
    assert.match(seen[0], /Go\.$/);
    assert.equal(seen[1], '1 turn from the assistant hidden');
    assert.match(seen[2], /^You, meanwhile\s*Not that one\./);
    await run(page, 'transcript.collapse-tools');
    assert.deepEqual(await look(), seen, 'nothing is said of tools in a turn that is hidden');
    await run(page, 'transcript.collapse-tools');
    await run(page, 'transcript.only-you');
    assert.deepEqual(await look(), all);
  }, ['/s/meanwhile.jsonl']));

test('copying a turn gives its text without its label; a tool its whole output; a drag what it shows; nothing reaches an operation', () =>
  withPage(async (page) => {
    await settled(page);
    // Every registered operation's canApply counts its calls from here: none may be asked about a derived selection.
    await page.evaluate(async () => {
      const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /packages\/core\/src\/operations\/index\.ts/.test(n));
      const { OPERATIONS } = await import(url);
      window.__canApply = 0;
      for (const op of OPERATIONS) {
        const was = op.canApply.bind(op);
        op.canApply = (input) => {
          window.__canApply++;
          return was(input);
        };
      }
    });
    const M = await mod(page);
    // A click on the label selects the turn; ⌘C copies its text.
    await page.locator('.marxy-turn >> nth=0').locator('[data-marxy-speaker]').click();
    await page.keyboard.press(`${M}+KeyC`);
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.equal(await copied(page), 'The indexer takes 40 seconds on my notes folder.\nCan you find out why?');
    // The assistant's turn: its text as shown, folds as their one line.
    await page.locator('.marxy-turn >> nth=1').locator('[data-marxy-speaker]').click();
    await page.keyboard.press(`${M}+KeyC`);
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length === 2);
    const agentText = await copied(page);
    assert.ok(agentText.startsWith('Thinking · 12 words\n\nI\'ll profile a cold run first'), agentText);
    assert.ok(agentText.includes('Tool · Bash · 4 lines') && agentText.includes('`notes\u202etxt.md`'));
    // A tool line opens on a click and its ⌘C is the whole output.
    const bash = page.locator('.marxy-tool >> nth=0').locator('.marxy-tool-line');
    await bash.click();
    assert.equal(await bash.getAttribute('aria-expanded'), 'true');
    assert.match(await page.locator('.marxy-tool >> nth=0').locator('.marxy-tool-body').innerText(), /indexed 932 files in 41\.8s/);
    await page.keyboard.press(`${M}+KeyC`);
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length === 3);
    assert.equal(await copied(page), 'indexed 932 files in 41.8s\n  parse      2.1s\n  \u001b[31mhighlight 37.9s\u001b[0m\n  write      1.8s');
    // Copy source lines, from the turn's menu: the exact bytes of the lines it came from.
    await page.locator('.marxy-turn >> nth=2').locator('[data-marxy-speaker]').click({ button: 'right' });
    const rows = await page.evaluate(() => [...document.querySelectorAll('.marxy-verb-menu [role="menuitem"]')].map((r) => r.querySelector('span')?.textContent));
    assert.deepEqual(rows, ['Copy turn', 'Copy as…', 'Copy source lines', 'Copy prompts', 'Jump to source', 'Open in Source']);
    await page.locator('.marxy-verb-menu [data-row-key="transcript.copy-source-lines"]').click();
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length === 4);
    assert.equal(await copied(page), `${SESSION.split('\n')[8]}\n`);
    // A click on a prompt's text or on a reply selects nothing of the app's: neither resolves to a node of any document.
    await page.locator('.marxy-derived-plain >> nth=0').click();
    await page.locator('.marxy-derived-markdown >> nth=1').click();
    assert.equal(await page.evaluate(() => window.__marxyHandle.selection.state().selection.kind), 'none');
    // A drag: the text as displayed, the override's character and not its label.
    const dragged = await page.evaluate(() => {
      const code = [...document.querySelectorAll('[data-marxy-derived] code')].find((c) => c.querySelector('.marxy-invisible-bidi'));
      const range = document.createRange();
      range.selectNodeContents(code);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      const event = new ClipboardEvent('copy', { clipboardData: new DataTransfer(), bubbles: true, cancelable: true });
      code.dispatchEvent(event);
      return { text: event.clipboardData.getData('text/plain'), prevented: event.defaultPrevented };
    });
    assert.deepEqual(dragged, { text: 'notes\u202etxt.md', prevented: true });
    // With the drag still on the page, every command is asked whether it applies, as the palette and the verb menu ask:
    // no operation is handed anything, because the app's own selection never took the drag.
    await page.evaluate(async () => {
      const { buildAppContext } = await import('/src/selection/bind.ts');
      const ctx = buildAppContext(window.__marxyHandle);
      for (const c of window.__marxyHandle.commands()) {
        try {
          c.when(ctx);
        } catch {}
      }
    });
    assert.equal(await page.evaluate(() => window.__canApply), 0, 'no operation was asked about a derived selection');
    const selection = await page.evaluate(() => window.__marxyHandle.selection.state().selection.kind);
    assert.equal(selection, 'none');
    assert.equal(await writes(page), 0);
  }));

test('Jump to source selects the turn\'s lines in Source; a dropped count unfolds to its lines', () =>
  withPage(async (page) => {
    await settled(page);
    await page.locator('.marxy-transcript-count[data-marxy-dropped="unknown"]').click();
    const unknown = await page.locator('ul.marxy-transcript-dropped[data-marxy-dropped="unknown"]').innerText();
    assert.match(unknown, /mystery-record · 1 line: 14/);
    await page.locator('.marxy-turn >> nth=2').locator('[data-marxy-speaker]').click({ button: 'right' });
    await page.locator('.marxy-verb-menu [data-row-key="transcript.jump"]').click();
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.view.mode === 'source');
    const selected = await page.evaluate(async () => {
      const { activeSourceEditor } = await import('/src/source/editor.ts');
      const editor = activeSourceEditor(window.__marxyHandle.panes().focused.parts.source);
      const { from, to } = editor.view.state.selection.main;
      return editor.view.state.sliceDoc(from, to);
    });
    assert.equal(selected, `${SESSION.split('\n')[8]}\n`, 'the turn is the whole of its line, its newline with it');
    assert.equal(await writes(page), 0);
  }));

test('the agent finishes its last line and writes another: Read derives the view again, and nothing is written', () =>
  withPage(async (page) => {
    await settled(page);
    const before = await page.evaluate(() => ({
      pending: document.querySelector('.marxy-pending')?.textContent ?? null,
      turns: document.querySelectorAll('.marxy-turn').length,
    }));
    assert.deepEqual(before, { pending: 'Still being written · line 18', turns: 6 });
    const finished = `${SESSION}"}]}}\n${line({ type: 'user', message: { role: 'user', content: 'Thanks.' } })}\n`;
    const writesBefore = await writes(page);
    await page.evaluate((text) => window.__outside('/s/40-session.jsonl', text), finished);
    await page.waitForFunction(() => document.querySelectorAll('.marxy-turn').length === 7);
    await settled(page);
    const after = await page.evaluate(() => ({
      pending: document.querySelector('.marxy-pending')?.textContent ?? null,
      last: [...document.querySelectorAll('.marxy-turn')].at(-1).innerText,
      agentLast: [...document.querySelectorAll('.marxy-turn[data-marxy-turn="agent"]')].at(-1).innerText,
      mode: window.__marxyHandle.panes().focused.view.mode,
    }));
    assert.equal(after.pending, null, 'the line is finished');
    assert.equal(after.mode, 'rendered');
    assert.match(after.last, /Thanks\./);
    assert.match(after.agentLast, /Writing the sum/, 'the finished line joined the assistant\'s last turn');
    assert.equal(await writes(page), writesBefore + 1, 'the other program\'s write, and none of the app\'s');
  }, ['/s/40-session.jsonl'], { guard: true }));

test('a rule\'s read decides the mode of any file, not only a session: a code file in Read, a Markdown file in Source', () =>
  withPage(async (page) => {
    await page.evaluate(() => window.__marxyHandle.open('/ruled/tool.py'));
    assert.equal(await modeNow(page), 'rendered', 'read = true opens a .py in Read');
    await page.evaluate(() => window.__marxyHandle.open('/kept/notes.md'));
    assert.equal(await modeNow(page), 'source', 'read = false opens a .md in Source');
    assert.equal(await writes(page), 0);
  }));

test('a session as tools write it today: nothing of unknown type, no empty thinking, the file it was given; Metadata says its model, times and tokens', () =>
  withPage(async (page) => {
    await settled(page);
    const seen = await page.evaluate(() => {
      const root = window.__marxyHandle.panes().focused.parts.article.querySelector('[data-marxy-derived]');
      return {
        head: root.querySelector('.marxy-transcript-head').textContent,
        folds: [...root.querySelectorAll('.marxy-tool-line')].map((b) => [...b.children].map((c) => c.textContent)),
        speakers: [...root.querySelectorAll('.marxy-turn')].map((t) => t.getAttribute('data-marxy-turn')),
      };
    });
    assert.match(seen.head, /^Derived from 12 lines of JSONL · 6 not shown · Source/);
    assert.deepEqual(seen.speakers, ['you', 'agent']);
    assert.deepEqual(seen.folds, [['Attached · plan.md', 'notes/', '2 lines'], [`Tool · ${LONG_NAME}`, 'notes/plan.md, with more words than a narrow row has room for', '1 line']]);
    await page.locator('.marxy-attached .marxy-tool-line').click();
    assert.match(await page.locator('.marxy-attached .marxy-tool-body').innerText(), /notes\/plan\.md\s+- \[x\] parse\n- \[ \] draw/);

    // Metadata, in Read (from the view that is there) and for a file that opened in Source (from its bytes).
    const rows = () => page.evaluate(() => [...document.querySelectorAll('.marxy-l-kv[data-marxy-left-row^="w:"]')].map((el) => [...el.children].slice(0, 2).map((c) => c.textContent)));
    const saidRows = async () => {
      await page.waitForFunction(() => document.querySelector('.marxy-l-kv[data-marxy-left-row="w:Tokens out"]') !== null);
      return rows();
    };
    await page.evaluate(() => window.__marxyHandle.frame().left.show('metadata'));
    const inRead = await saidRows();
    assert.deepEqual(inRead.map(([k]) => k), ['Model', 'Began', 'Last line', 'Tokens in', 'From cache', 'Tokens out']);
    assert.equal(inRead[0][1], 'model-a');
    assert.match(inRead[1][1], /^2[345] Dec 2026, \d\d:\d\d$/);
    assert.deepEqual(inRead.slice(3).map(([, v]) => v), ['42,008', '40,000', '85'], 'one message over three lines is one message');
    // The session is still going: a second line of its last message, then another message.
    const more = `${said('m2', '11:30:01', [{ type: 'text', text: 'Really.' }], 6)}\n${said('m3', '11:31:00', [{ type: 'text', text: 'Yes.' }], 100)}\n`;
    await page.evaluate((text) => window.__outside('/s/today.jsonl', text), TODAY + more);
    await page.waitForFunction(() => document.querySelector('.marxy-l-kv[data-marxy-left-row="w:Tokens out"]')?.children[1]?.textContent === '186');
    await openFile(page, '/r/40-session.jsonl');
    await page.waitForFunction(() => /model-name-x/.test(document.querySelector('.marxy-l-kv[data-marxy-left-row="w:Model"]')?.textContent ?? ''));
    await openFile(page, '/s/long.jsonl');
    await page.waitForFunction(() => document.querySelector('.marxy-l-kv[data-marxy-left-row^="w:"]') === null, null, { timeout: 10_000 });
  }, ['/s/today.jsonl'], { guard: true }));

test('a session that opens in Source has its model, times and tokens in Metadata too', () =>
  withPage(async (page) => {
    assert.equal(await modeNow(page), 'source');
    await page.evaluate(() => window.__marxyHandle.frame().left.show('metadata'));
    await page.waitForFunction(() => document.querySelector('.marxy-l-kv[data-marxy-left-row="w:Tokens out"]')?.children[1]?.textContent === '85');
  }, ['/kept/today.jsonl']));

test('a tool call with a long name keeps its row inside itself, narrow and wide, and says the name whole once open', () =>
  withPage(async (page) => {
    await settled(page);
    for (const width of [360, 1360]) {
      const row = await page.evaluate((w) => {
        const line = document.querySelector('.marxy-tool .marxy-tool-line');
        line.parentElement.style.width = `${w}px`;
        const box = line.getBoundingClientRect();
        const of = (cls) => line.querySelector(cls).getBoundingClientRect();
        const [name, hint, size] = ['.marxy-tool-name', '.marxy-tool-hint', '.marxy-tool-size'].map(of);
        return { width: box.width, over: line.scrollWidth - line.clientWidth, right: box.right - size.right, gaps: [hint.left - name.right, size.left - hint.right], hint: hint.width, cut: line.querySelector('.marxy-tool-name').scrollWidth > name.width + 1, title: line.querySelector('.marxy-tool-name').title };
      }, width);
      assert.equal(row.width, width);
      assert.ok(row.over <= 0 && row.right >= 0 && row.gaps.every((g) => g >= 0) && row.hint > 20, `inside its row at ${width}: ${JSON.stringify(row)}`);
      assert.equal(row.cut, width === 360);
      assert.equal(row.title, LONG_NAME);
    }
    await page.locator('.marxy-tool .marxy-tool-line').click();
    const open = await page.evaluate(() => {
      const line = document.querySelector('.marxy-tool .marxy-tool-line');
      line.parentElement.style.width = '360px';
      const name = line.querySelector('.marxy-tool-name');
      return { whole: name.scrollWidth <= Math.ceil(name.getBoundingClientRect().width) + 1, over: line.scrollWidth - line.clientWidth };
    });
    assert.ok(open.whole && open.over <= 0, JSON.stringify(open));
  }, ['/s/today.jsonl']));
