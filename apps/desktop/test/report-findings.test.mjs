// The findings of a report, in the app and in WebKit: the ids hang in the margin in one column, the sentences start at the
// text's edge, and find, copy, the cursor and a reload read the page as they did. The rule itself is unit tested in
// packages/core/src/outline/findings.test.ts.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { findingsOf } from '@marxy/core/src/outline/findings.ts';
import { parseMarkdown } from '@marxy/core/src/parse/parse.ts';
import { skip, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip }, fn);

const REPORT = `# Audit

## Summary

The page \`src/a.ts\` and \`src/b.ts\` were read, with \`pnpm check\` and \`git log\` beside them, and this goes on for long enough to fill a line and start another one.

- one
- two
- three
- four
- five

## What is wrong

- **MT-01 [BLOCKER] The first screen waits for a font that is never on the page.** Nothing is painted for a second, and a reader on a slow disk sees an empty window for two.
- **MT-02** A held key opens the same file eleven times over, and leaves eleven watchers behind it that nobody closes until the app does.
- \`MT-03\`: *slanted* words, a colon and a code span, going on for long enough that they are set on more than one line at any width.
- An item with no id keeps its bullet.

The paragraph after the list.

- REL-WIN-12b · The workflow never checks that the installer it signs is the one that it built, so a stale one passes.
- REL-WIN-13 · Short.

1. MT-08 in a numbered list
2. MT-09 in a numbered list

> - Q-06 · In a quote, whose items indent by the whole box since the quote has no margin of its own to hang a mark in.
> - Q-07 · Short.

### REL-04 [SHOULD] The workflow never checks what it signs

Text.

### B174: Two panes on one file disagree

Text.

### B175 no tag and no separator

Text.
`;
const LIST = '# One\n\nText.\n\n- MT-01 [SHOULD] one\n- MT-02 two\n';
const PARTS = '### REL-04 [SHOULD] Words\n\n- **MT-01 [SHOULD] Bold.** Plain.\n- `MT-02`: two\n- [MT-03 [x]](#x) three\n\nText.\n\n- [ ] MT-08 [x] a task\n';
// Ids with nothing after them: in a tight list, before a nested list, and in a loose list.
const BARE = `# One

Text.

- F63
- F64
- F65

After the tight list.

- MT-01
  - a thing under it
  - another
- MT-02:
  - a thing under that
- MT-03 words of its own

After the nested ones.

- Q-07

- Q-08

- Q-09

After the loose list.
`;
// Items whose text runs straight on from an id: each is the line its author wrote, in a list with findings and in one with none.
// The last stands in code: in words the page draws two hyphens as a dash.
const RUN_ON = ['REL-04.1 the first part', 'REL-04.2 the second part', 'F63–F70: the rows left', 'F71–F85: the rows done', 'R10, R11: decide', 'R12, R13: ask', 'MT-03/MT-04 both fail', 'R14 / 15', 'F86 -- F90'];
// Items that name another id, or whose separator has no space after it, are findings: what stands at the text's edge is the sentence.
const OWN = [['SEC-01', ' the S3 bucket is open'], ['SEC-02：', '全角のコロン'], ['SEC-03—', 'the long dash']];
const RUNS_ON = `# One

Text.

- ${RUN_ON[0]}
- ${RUN_ON[1]}

Text.

- ${RUN_ON[2]}
- ${RUN_ON[3]}

Text.

- ${RUN_ON[4]}
- ${RUN_ON[5]}

Text.

- MT-01 one
- MT-02 two
- ${RUN_ON[6]}
- MT-05[^1] noted
- MT-06$x$ a formula
- MT-07 $y$ another

Text.

- ${RUN_ON[7]}
- \`${RUN_ON[8]}\`

Text.

- ${OWN.map((parts) => parts.join('')).join('\n- ')}

### REL-05.1: the third part

[^1]: A note.
`;
const files = {
  '/r/audit.md': REPORT,
  '/r/notes/2026-10-08.md': `2026-10-08\n\n${REPORT}`,
  '/r/README.md': `# Parts\n\n${PARTS}`,
};

const showAs = (page, id) =>
  page.evaluate(async (id) => {
    const { commands } = await import('/src/commands/index.ts');
    const { buildAppContext } = await import('/src/selection/bind.ts');
    await commands().find((c) => c.id === id).run(buildAppContext(window.__marxyHandle));
  }, id);

const kind = () => document.querySelector('section.marxy-pane').getAttribute('data-marxy-kind');

/** Every finding as it stands: its id's box, the first character after its id and separator, and the lines it is set on. */
const findings = () => {
  const doc = document.getElementById('doc');
  const edge = [...doc.querySelectorAll('p')].find((p) => p.textContent.startsWith('The paragraph after')).getBoundingClientRect().left;
  const round = (n) => Math.round(n * 10) / 10;
  return [...doc.querySelectorAll('.marxy-finding')].map((el) => {
    const id = el.querySelector('.marxy-id:not(.marxy-separator *)');
    const range = document.createRange();
    range.selectNodeContents(id);
    const box = range.getBoundingClientRect();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let first = null;
    for (let n = walker.nextNode(); n && !first; n = walker.nextNode()) {
      if (n.parentElement.closest('.marxy-id')) continue;
      const at = n.data.search(/\S/);
      if (at < 0) continue;
      range.setStart(n, at);
      range.setEnd(n, at + 1);
      first = range.getBoundingClientRect();
    }
    const line = parseFloat(getComputedStyle(el).lineHeight);
    return {
      id: id.textContent,
      place: el.nodeName,
      in: el.parentElement.closest('blockquote') ? 'quote' : 'page',
      left: round(box.left - edge),
      right: round(box.right - edge),
      text: round(first.left - edge),
      sameLine: Math.abs((box.top + box.bottom) / 2 - (first.top + first.bottom) / 2) < line / 2,
      lines: round(el.getBoundingClientRect().height / line),
      size: getComputedStyle(id).fontSize,
      weight: getComputedStyle(id).fontVariationSettings,
      bullet: getComputedStyle(el).listStyleType,
    };
  });
};

for (const width of [620, 1200, 1800])
  test(`at ${width} px the ids stand in one column and the sentences at the text's edge`, () =>
    withApp({ files, open: ['/r/audit.md'], viewport: { width, height: 900 } }, async (page, app) => {
      await app.typesetIdle();
      assert.equal(await page.evaluate(kind), 'report');
      const all = await page.evaluate(findings);
      assert.deepEqual(all.map((f) => f.id), ['MT-01', 'MT-02', 'MT-03', 'REL-WIN-12b', 'REL-WIN-13', 'Q-06', 'Q-07', 'REL-04', 'B174']);
      for (const f of all) {
        assert.equal(f.size, '15px', f.id);
        assert.ok(f.sameLine, `${f.id} is on its sentence's first line`);
        assert.ok(f.right <= f.text, `${f.id} ends before its sentence starts`);
        if (f.place === 'LI') {
          assert.equal(f.bullet, 'none', f.id);
          assert.ok(Math.abs(f.lines - Math.round(f.lines)) < 0.04, `${f.id} is set on whole lines: ${f.lines}`);
        }
      }
      const lists = [all.slice(0, 3), all.slice(3, 5), all.slice(5, 7)];
      for (const list of lists) {
        for (const f of list) {
          assert.ok(Math.abs(f.left - list[0].left) <= 0.5, `${f.id} starts where ${list[0].id} does: ${f.left}, ${list[0].left}`);
          assert.ok(Math.abs(f.text - list[0].text) <= 1.5, `${f.id}'s sentence starts where ${list[0].id}'s does: ${f.text}, ${list[0].text}`);
        }
      }
      const heads = all.slice(7);
      if (width === 620) for (const f of heads) assert.ok(Math.abs(f.left) <= 0.5 && f.text > f.right + 4, `${f.id} is run in: ${f.left}`);
      else {
        // The longest ids need more than the margin has at 1200 px: that list indents by what is missing.
        for (const f of [...lists[0], ...(width === 1800 ? lists[1] : []), ...heads]) assert.ok(Math.abs(f.text) <= 1.5 && f.right < 0, `${f.id} hangs, and its words are at the text's edge: ${f.text}`);
      }
      const apart = await page.evaluate(() => {
        const [a, b] = document.querySelectorAll('#doc li.marxy-finding');
        return b.getBoundingClientRect().top - a.getBoundingClientRect().bottom;
      });
      assert.ok(Math.abs(apart - 15) < 0.6, `half a line between two findings: ${apart}`);
      const sideways = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
      assert.ok(sideways <= 0, `nothing runs past the pane: ${sideways}`);
      const clipped = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.marxy-hung .marxy-id')].map((e) => e.getBoundingClientRect().left)) - document.getElementById('marxy-main').getBoundingClientRect().left);
      assert.ok(clipped >= 0, `no id is cut at the pane's edge: ${clipped}`);
    }));

for (const width of [620, 1200])
  test(`at ${width} px an id with nothing after it has a line of its own`, () =>
    withApp({ files: { '/r/reports/bare.md': BARE }, open: ['/r/reports/bare.md'], viewport: { width, height: 1200 } }, async (page, app) => {
      await showAs(page, 'kind.show-as.report');
      await page.waitForFunction(() => document.querySelectorAll('#doc .marxy-finding').length === 9);
      await app.typesetIdle();
      const seen = await page.evaluate(() => {
        const doc = document.getElementById('doc');
        const line = parseFloat(getComputedStyle(doc).lineHeight);
        const range = document.createRange();
        const boxOf = (node) => {
          range.selectNodeContents(node);
          const { left, top, bottom, width } = range.getBoundingClientRect();
          return { text: node.textContent.trim(), left, middle: (top + bottom) / 2, width };
        };
        const ids = [...doc.querySelectorAll('.marxy-id:not(.marxy-separator *)')].map(boxOf);
        const words = [];
        const walker = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.data.trim() !== '' && !n.parentElement.closest('.marxy-hung')) words.push(boxOf(n));
        return { line, ids, words };
      });
      const { line, ids, words } = seen;
      assert.deepEqual(ids.map((id) => id.text), ['F63', 'F64', 'F65', 'MT-01', 'MT-02', 'MT-03', 'Q-07', 'Q-08', 'Q-09']);
      ids.forEach((id, i) => {
        assert.ok(id.width > 10, `${id.text} is drawn`);
        if (i > 0) assert.ok(id.middle - ids[i - 1].middle > line * 0.9, `${id.text} is a line or more under ${ids[i - 1].text}: ${id.middle - ids[i - 1].middle}`);
        const beside = words.filter((word) => Math.abs(word.middle - id.middle) < line * 0.6).map((word) => word.text).join(' ');
        assert.equal(beside, id.text === 'MT-03' ? 'words of its own' : '', `what stands on the line of ${id.text}`);
      });
      for (const list of [ids.slice(0, 3), ids.slice(3, 6), ids.slice(6)]) for (const id of list) assert.ok(Math.abs(id.left - list[0].left) <= 0.5, `${id.text} is in the column of ${list[0].text}`);
    }));

for (const width of [620, 1200])
  test(`at ${width} px a line whose text runs straight on from an id reads as it was written, and one with an id of its own is a finding`, () =>
    withApp({ files: { '/r/reports/on.md': RUNS_ON }, open: ['/r/reports/on.md'], viewport: { width, height: 1200 } }, async (page, app) => {
      await showAs(page, 'kind.show-as.report');
      await page.waitForFunction(() => document.querySelectorAll('#doc .marxy-finding').length > 0);
      await app.typesetIdle();
      const seen = await page.evaluate(([lines, findings]) => {
        const items = [...document.querySelectorAll('#doc li')];
        const range = document.createRange();
        // What is drawn from the text's edge on, left to right.
        const read = (item) => {
          const edge = item.getBoundingClientRect().left;
          const drawn = [];
          const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            range.selectNodeContents(n);
            const box = range.getBoundingClientRect();
            if (box.width > 0 && box.left >= edge - 1) drawn.push([box.left, n.data]);
          }
          return drawn.sort((a, b) => a[0] - b[0]).map(([, text]) => text).join('').trim();
        };
        const named = (line) => items.find((item) => item.textContent.trim() === line);
        const own = lines.map(named);
        return { read: own.map((item) => item && read(item)), sentences: findings.map((line) => named(line) && read(named(line))), bullets: own.map((item) => item && getComputedStyle(item).listStyleType), ids: [...document.querySelectorAll('#doc .marxy-id:not(.marxy-separator *)')].map((e) => e.textContent) };
      }, [RUN_ON, OWN.map((parts) => parts.join(''))]);
      assert.deepEqual(seen.read, RUN_ON);
      assert.deepEqual(seen.bullets, RUN_ON.map(() => 'disc'));
      assert.deepEqual(seen.sentences, OWN.map(([, sentence]) => sentence.trim()));
      assert.deepEqual(seen.ids, ['MT-01', 'MT-02', 'MT-07', 'SEC-01', 'SEC-02', 'SEC-03']);
      const told = findingsOf(parseMarkdown(new TextEncoder().encode(RUNS_ON), { file: '/r/reports/on.md' })).map((f) => f.id);
      assert.deepEqual(seen.ids, told, "core's list of findings says the same");
    }));

test('an item with no id keeps its bullet, and numbered lists and other kinds are left alone', () =>
  withApp({ files, open: ['/r/audit.md'] }, async (page) => {
    const plain = await page.evaluate(() => {
      const item = [...document.querySelectorAll('#doc li')].find((li) => li.textContent.startsWith('An item'));
      return [getComputedStyle(item).listStyleType, document.querySelectorAll('#doc ol .marxy-id').length];
    });
    assert.deepEqual(plain, ['disc', 0]);
    await page.evaluate(() => window.__marxyHandle.open('/r/notes/2026-10-08.md'));
    assert.equal(await page.evaluate(kind), 'notes');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#doc :is(.marxy-id, .marxy-tag, .marxy-finding, .marxy-findings)').length), 0);
  }));

test('the marks change no text, marking twice marks once, and taking them out leaves the page as it was', () =>
  withApp({ files, open: ['/r/README.md'], full: false }, async (page) => {
    // A readme, which has none of its own: what it is before is what no mark has touched.
    const seen = await page.evaluate(async () => {
      const { markFindings, unmarkFindings } = await import('/src/render/findings.ts');
      const root = document.getElementById('doc').cloneNode(true);
      root.normalize();
      const was = root.innerHTML;
      const text = root.textContent;
      const none = root.querySelector('.marxy-id') === null;
      markFindings(root);
      const marked = root.innerHTML;
      const ids = [...root.querySelectorAll('.marxy-id')].map((e) => e.textContent);
      const tags = [...root.querySelectorAll('.marxy-tag')].map((e) => e.textContent);
      const same = root.textContent === text;
      markFindings(root);
      const twice = root.innerHTML === marked;
      unmarkFindings(root);
      return { none, same, twice, back: root.innerHTML === was, ids, tags };
    });
    assert.deepEqual(seen, { none: true, same: true, twice: true, back: true, ids: ['REL-04', 'MT-01', 'MT-02', ':', 'MT-03'], tags: ['[SHOULD]', '[SHOULD]'] });
  }));

test("the page and core's list of findings agree", () =>
  withApp({ files, open: ['/r/audit.md'] }, async (page) => {
    const drawn = await page.evaluate(() => [...document.querySelectorAll('#doc .marxy-finding')].map((el) => [el.nodeName === 'LI' ? 'list' : 'heading', el.querySelector('.marxy-id').textContent, el.querySelector('.marxy-tag')?.textContent ?? '']));
    const told = findingsOf(parseMarkdown(new TextEncoder().encode(REPORT), { file: '/r/audit.md' })).map((f) => [f.place, f.id, f.tag]);
    assert.deepEqual(drawn, told);
  }));

test('find shows an id, the cursor walks the findings, and a copy of one is its text', () =>
  withApp({ files, open: ['/r/audit.md'] }, async (page, app) => {
    await page.keyboard.press(`${app.mod}+KeyF`);
    await page.keyboard.type('MT-02');
    await page.waitForFunction(() => document.querySelector('.marxy-find-count')?.textContent === '1 of 1');
    const hit = await page.evaluate(() => {
      const range = [...(CSS.highlights.get('marxy-find-current') ?? [])][0];
      const box = range.getBoundingClientRect();
      return { text: range.toString(), wide: box.width > 30, seen: box.left >= 0 && box.top >= 0 && box.bottom <= innerHeight };
    });
    assert.deepEqual(hit, { text: 'MT-02', wide: true, seen: true });
    await page.keyboard.press('Escape');
    const copied = await page.evaluate(() => {
      const item = [...document.querySelectorAll('#doc li')].find((li) => li.textContent.startsWith('MT-02'));
      const range = document.createRange();
      range.selectNodeContents(item);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      return getSelection().toString().replace(/\s+/g, ' ').slice(0, 30);
    });
    assert.equal(copied, 'MT-02 A held key opens the sam');
    await page.evaluate(() => { getSelection().removeAllRanges(); document.activeElement?.blur?.(); });
    const at = () => page.evaluate(() => document.querySelector('.marxy-article .marxy-cursor')?.textContent.trim().slice(0, 5) ?? null);
    for (let i = 0; i < 40 && !(await at())?.startsWith('MT-01'); i++) await page.keyboard.press((await at())?.startsWith('MT-0') ? 'l' : 'j');
    assert.equal(await at(), 'MT-01');
    await page.keyboard.press('l');
    await page.keyboard.press('j');
    assert.equal(await at(), 'MT-02', 'from one finding to the next');
    // Only this: the finding is alone, and its id with it.
    await page.keyboard.press('v');
    await page.waitForFunction(() => document.querySelector('.marxy-article .marxy-focus-out'));
    const alone = await page.evaluate(() => [...document.querySelectorAll('#doc .marxy-hung:not(.marxy-separator) .marxy-id')].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('.marxy-focus-out')).map((e) => [e.textContent, e.getBoundingClientRect().left >= document.getElementById('marxy-main').getBoundingClientRect().left]));
    assert.deepEqual(alone, [['MT-02', true]]);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.marxy-article .marxy-focus-out').length), 0);
  }));

test('in a long report a finding drawn again for a link defined at its end keeps its marks', () => {
  const rows = Array.from({ length: 6000 }, (_, i) => `Paragraph ${i} of plain words, one to a block, for a page long enough to be drawn in parts.`).join('\n\n');
  const text = `# Long\n\n## Summary\n\n- MT-01 [SHOULD] see [the note][far]\n- MT-02\n\n## Context\n\n${rows}\n\n[far]: https://example.test/far\n`;
  return withApp({ files: { '/r/home.md': '# Home\n', '/r/long.md': text }, open: ['/r/home.md'] }, async (page, app) => {
    // Whether the page was drawn from its first part, as the parse worker answers.
    await page.evaluate(() => {
      const Real = window.Worker;
      window.__first = 0;
      window.Worker = class extends Real {
        set onmessage(fn) {
          super.onmessage = (event) => {
            if (event.data?.first) window.__first++;
            return fn(event);
          };
        }
      };
    });
    await page.evaluate(() => window.__marxyHandle.open('/r/long.md'));
    await app.contentComplete();
    await app.typesetIdle();
    assert.equal(await page.evaluate(kind), 'report');
    const seen = await page.evaluate(() => {
      const list = document.querySelector('#doc ul');
      return { first: window.__first, linked: list.querySelector('a') !== null, list: list.className, ids: [...list.querySelectorAll('.marxy-hung')].map((e) => e.textContent), tags: list.querySelectorAll('.marxy-tag').length };
    });
    assert.deepEqual(seen, { first: 1, linked: true, list: 'marxy-findings', ids: ['MT-01', 'MT-02'], tags: 1 });
  });
});

test('a reload that adds a finding marks it, and Show as takes the marks out and puts them back', () =>
  withApp({ files: { '/r/reports/a.md': LIST }, open: ['/r/reports/a.md'], guard: true }, async (page) => {
    const ids = () => page.evaluate(() => [...document.querySelectorAll('#doc .marxy-id')].map((e) => e.textContent));
    await showAs(page, 'kind.show-as.report');
    await page.waitForFunction(() => document.querySelectorAll('#doc .marxy-id').length === 2);
    await page.evaluate((text) => window.__outside('/r/reports/a.md', text), `${LIST}- MT-03 three\n`);
    await page.waitForFunction(() => document.querySelectorAll('#doc .marxy-id').length === 3);
    assert.deepEqual(await ids(), ['MT-01', 'MT-02', 'MT-03']);
    await showAs(page, 'kind.show-as.article');
    await page.waitForFunction(() => document.querySelectorAll('#doc .marxy-id').length === 0);
    await showAs(page, 'kind.show-as.report');
    await page.waitForFunction(() => document.querySelectorAll('#doc .marxy-id').length === 3);
  }));
