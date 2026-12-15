// Where the column sits in its pane (config.toml `column`, on the root as data-marxy-column): Offset, the default, leads the
// column by a fifth of the room from 2.5 em to 8 em and never past centred; Left by 2.5 em; Centred halves the room, as the
// page always was. Wide blocks run into the room after the column, margin notes take it, a right-to-left page mirrors, a
// narrow pane and each of two panes stay centred, and moving the column sets no line again. The real app over the memory
// shell, config.toml at `/config`. Playwright WebKit.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { typesetIdle } from './support/kit.mjs';
import { readFileSync } from 'node:fs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const PROSE = [
  '# On margins',
  '',
  'The measure is counted in characters, and the margins are what the window leaves. A long paragraph runs on here so that the typesetter has several lines to break, and so that a line moved by the column would show as a box in a different place rather than a different line.',
  '',
  'A second paragraph, shorter, with a list after it.',
  '',
  '- one item',
  '- a second item',
  '',
  '1. a numbered item',
  '2. and another',
  '',
].join('\n');

const TABLE = [
  '# Replica lag',
  '',
  'Lag stayed under a second until the vacuum began.',
  '',
  '| Time (UTC) | Host | Lag (ms) | WAL written (MB) | Replay (MB) | Vacuum phase | Autovacuum workers | Note |',
  '| --- | --- | ---: | ---: | ---: | --- | ---: | --- |',
  '| 02:15 | db-replica-2 | 2,310 | 1,904 | 1,690 | scanning heap | 3 | vacuum starts on audit_log, the long vacuum of the night |',
  '| 02:30 | db-replica-2 | 9,870 | 3,120 | 2,415 | vacuuming indexes | 3 | lag alert fired, and the page went to the on-call engineer |',
  '',
  'The fix.',
  '',
].join('\n');

const NOTES = [
  '# Notes',
  '',
  'A line that calls a note.[^1] The paragraph goes on for a while so that it fills a few lines of the column at this width.',
  '',
  'A last paragraph, with a second note.[^2]',
  '',
  '[^1]: The first note, a sentence or two long, set beside its line when the margin has room.',
  '[^2]: The second note.',
  '',
].join('\n');

const RTL = `${readFileSync(new URL('../../../fixtures/corpus/08-rtl.md', import.meta.url), 'utf8')}\n\`\`\`js\nfoo();\n\`\`\`\n`;
const FILES = { '/r/rtl.md': RTL, '/r/prose.md': PROSE, '/r/table.md': TABLE, '/r/notes.md': NOTES, '/r/other.md': PROSE };

/** Where article `id`'s text sits in its pane: the gaps from the pane's edge (and from its content edge, past the spine's room). */
const geometry = (page, id = 'doc') =>
  page.evaluate((id) => {
    const a = document.getElementById(id);
    const pane = a.parentElement;
    const r = a.getBoundingClientRect();
    const p = pane.getBoundingClientRect();
    const s = getComputedStyle(a);
    const gutter = parseFloat(s.paddingLeft);
    const end = parseFloat(getComputedStyle(pane).paddingInlineEnd);
    const left = r.left + gutter;
    const right = r.right - parseFloat(s.paddingRight);
    const content = p.width - end;
    const column = right - left;
    return {
      place: document.documentElement.getAttribute('data-marxy-column'),
      pane: p.width,
      content,
      gutter,
      em: parseFloat(s.fontSize),
      column,
      free: Math.max(0, content - column - 2 * gutter),
      leftGap: left - p.left,
      rightGap: p.left + content - right,
    };
  }, id);

/** The lead each place gives, from what the pane leaves free: the rule the stylesheet sets out. */
const leadFor = (place, { free, em }) =>
  place === 'left' ? Math.min(free / 2, 2.5 * em) : place === 'centred' ? free / 2 : Math.min(free / 2, Math.min(8 * em, Math.max(2.5 * em, free * 0.2)));

/** Chooses the place as the Studio's Page tab does: written to config.toml (the default takes the key out) and applied. */
const place = (page, value) =>
  page.evaluate(async (v) => {
    const { writeAndApply } = await import('/src/theme/live-config.ts');
    if (!(await writeAndApply(window.__marxyHandle, 'column', v === 'offset' ? null : `"${v}"`))) throw new Error('config.toml was not written');
    if (document.documentElement.getAttribute('data-marxy-column') !== v) throw new Error(`the root says ${document.documentElement.getAttribute('data-marxy-column')}`);
  }, value);

for (const width of [1440, 1920]) {
  test(`at ${width} px the text's lead is each place's: Offset by a fifth of the room, Left by 2.5 em, Centred in the middle`, async () => {
    await withFrame({ files: FILES, open: ['/r/prose.md'], viewport: { width, height: 900 } }, async (page) => {
      await typesetIdle(page);
      // The app put the default on the root from config.toml (no `column` there).
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-marxy-column')), 'offset');
      const seen = {};
      for (const value of ['offset', 'left', 'centred']) {
        await place(page, value);
        const g = await geometry(page);
        seen[value] = g;
        const at = `${value} at ${width}: ${JSON.stringify(g)}`;
        assert.ok(g.free > 200, `the pane is wide enough for the places to differ: ${at}`);
        assert.ok(Math.abs(g.leftGap - (g.gutter + leadFor(value, g))) <= 1, `lead ${g.leftGap - g.gutter}, not ${leadFor(value, g)}: ${at}`);
        assert.ok(g.leftGap <= g.rightGap + 1, `never past centred: ${at}`);
      }
      assert.ok(Math.abs(seen.centred.leftGap - seen.centred.rightGap) <= 1, `Centred is centred in what the pane leaves: ${JSON.stringify(seen.centred)}`);
      assert.ok(Math.abs(seen.left.leftGap - (seen.left.gutter + 2.5 * seen.left.em)) <= 1, `Left is the gutter and 2.5 em: ${JSON.stringify(seen.left)}`);
      assert.ok(seen.offset.leftGap > seen.left.leftGap && seen.offset.leftGap < seen.centred.leftGap, `Offset is between Left and Centred: ${JSON.stringify(seen)}`);
      // At 20 px type a pane this wide reaches the 8 em cap at 1920; at 1440 the fifth of the room is under it.
      if (width === 1920) assert.ok(Math.abs(seen.offset.leftGap - (seen.offset.gutter + 8 * seen.offset.em)) <= 1, `Offset stops at 8 em: ${JSON.stringify(seen.offset)}`);
      else assert.ok(seen.offset.leftGap - seen.offset.gutter < 8 * seen.offset.em - 1, `Offset is under its cap: ${JSON.stringify(seen.offset)}`);
    });
  });

  test(`at ${width} px a wide table gets the larger room after the column, and stays inside the pane`, async () => {
    await withFrame({ files: FILES, open: ['/r/table.md'], viewport: { width, height: 900 } }, async (page) => {
      await typesetIdle(page);
      const table = async (value) => {
        await place(page, value);
        return page.evaluate(() => {
          const t = document.querySelector('#doc table').getBoundingClientRect();
          const pane = document.getElementById('doc').parentElement;
          const p = pane.getBoundingClientRect();
          return { left: t.left, right: t.right, width: t.width, edge: p.right - parseFloat(getComputedStyle(pane).paddingInlineEnd) };
        });
      };
      const centred = await table('centred');
      const offset = await table('offset');
      const g = await geometry(page);
      assert.ok(offset.width > g.column + 1, `the table runs past the column: ${JSON.stringify({ offset, g })}`);
      assert.ok(offset.width > centred.width + 50, `Offset's table is wider than Centred's: ${JSON.stringify({ offset, centred })}`);
      for (const t of [offset, centred]) assert.ok(t.right <= t.edge + 1, `the table ends inside its pane: ${JSON.stringify(t)}`);
    });
  });
}

test('notes go beside the text, not under it, at a pane where Centred leaves no room for them', async () => {
  // About a 900 px pane at 20 px type: Centred leaves under the 170 px a note needs at the column's right, Offset more.
  await withFrame({ files: FILES, open: ['/r/notes.md'], viewport: { width: 1260, height: 900 } }, async (page) => {
    await typesetIdle(page);
    const g = await geometry(page);
    assert.ok(g.pane > 820 && g.pane < 980, `the pane is about 900 px: ${JSON.stringify(g)}`);
    await place(page, 'centred');
    await page.waitForFunction(() => !document.querySelector('#doc > .marxy-note-margin'));
    await place(page, 'offset');
    // Nothing resized: the notes move into the margin because the column moved.
    await page.waitForFunction(() => document.querySelectorAll('#doc > .marxy-note-margin').length === 2);
    const beside = await page.evaluate(() => {
      const a = document.getElementById('doc');
      const right = a.getBoundingClientRect().right - parseFloat(getComputedStyle(a).paddingRight);
      return [...a.querySelectorAll(':scope > .marxy-note-margin')].map((n) => n.getBoundingClientRect().left - right);
    });
    assert.ok(beside.every((d) => d >= 0), `each note starts right of the text: ${beside}`);
    await place(page, 'centred');
    await page.waitForFunction(() => !document.querySelector('#doc > .marxy-note-margin'));
  });
});

test('a right-to-left page mirrors: the lead is on its right and the room on its left', async () => {
  let ltr;
  await withFrame({ files: FILES, open: ['/r/prose.md'], viewport: { width: 1920, height: 900 } }, async (page) => {
    await typesetIdle(page);
    await place(page, 'offset');
    ltr = await geometry(page);
  });
  await withFrame({ files: FILES, open: ['/r/rtl.md'], viewport: { width: 1920, height: 900 } }, async (page) => {
    await typesetIdle(page);
    await place(page, 'offset');
    await page.waitForFunction(() => getComputedStyle(document.getElementById('doc')).direction === 'rtl');
    const rtl = await geometry(page);
    assert.ok(Math.abs(rtl.rightGap - ltr.leftGap) <= 1, `the right-to-left lead is the left-to-right one: ${JSON.stringify({ ltr, rtl })}`);
    assert.ok(Math.abs(rtl.leftGap - ltr.rightGap) <= 1, `and the room changes sides: ${JSON.stringify({ ltr, rtl })}`);
  });
});

test('a page that begins right to left takes that direction as a whole, and the lead mirrors with no help', async () => {
  await withFrame({ files: FILES, open: ['/r/rtl.md'], viewport: { width: 1920, height: 900 } }, async (page) => {
    await typesetIdle(page);
    await place(page, 'offset');
    assert.equal(await page.evaluate(() => document.getElementById('doc').getAttribute('dir')), 'rtl');
    const g = await geometry(page);
    assert.ok(g.rightGap < g.leftGap, `the lead is on the right of a right-to-left page: ${JSON.stringify(g)}`);
    // Code keeps its own direction inside it.
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#doc pre')).direction), 'ltr');
    // An edit that makes the first block left to right gives the page back its direction.
    await page.evaluate(async () => {
      await window.__marxyHandle.shell.writeFileAtomic('/r/rtl.md', new TextEncoder().encode('# English now\n\nשלום\n'));
      window.__marxyHandle.shell.emit([{ kind: 'modified', path: '/r/rtl.md' }]);
    });
    await page.waitForFunction(() => document.querySelector('#doc h1')?.textContent === 'English now');
    assert.equal(await page.evaluate(() => document.getElementById('doc').hasAttribute('dir')), false);
  });
  await withFrame({ files: FILES, open: ['/r/prose.md'], viewport: { width: 1920, height: 900 } }, async (page) => {
    await typesetIdle(page);
    assert.equal(await page.evaluate(() => document.getElementById('doc').hasAttribute('dir')), false);
  });
});

test('each of two panes keeps its column centred where the room is small', async () => {
  await withFrame({ files: FILES, open: ['/r/prose.md', '/r/other.md'], viewport: { width: 1440, height: 900 } }, async (page) => {
    await page.waitForFunction(() => document.getElementById('doc-2')?.querySelector('h1'));
    await typesetIdle(page);
    await typesetIdle(page, { root: '#doc-2' });
    await place(page, 'offset');
    for (const id of ['doc', 'doc-2']) {
      const g = await geometry(page, id);
      assert.ok(g.free < 5 * g.em, `a pane of two leaves little room: ${JSON.stringify(g)}`);
      assert.ok(Math.abs(g.leftGap - g.rightGap) <= 1, `${id} is centred in its own pane: ${JSON.stringify(g)}`);
    }
  });
});

test('a narrow pane keeps its column centred whatever the place', async () => {
  await withFrame({ files: FILES, open: ['/r/prose.md'], viewport: { width: 700, height: 900 } }, async (page) => {
    await typesetIdle(page);
    for (const value of ['offset', 'left', 'centred']) {
      await place(page, value);
      const g = await geometry(page);
      assert.ok(g.free < 5 * g.em, `the pane is narrow: ${JSON.stringify(g)}`);
      assert.ok(Math.abs(g.leftGap - g.rightGap) <= 1, `${value} is centred in a narrow pane: ${JSON.stringify(g)}`);
    }
  });
});

test('moving the column sets no line again: every line box is the same, only the column moved', async () => {
  await withFrame({ files: FILES, open: ['/r/prose.md'], viewport: { width: 1440, height: 900 } }, async (page) => {
    await typesetIdle(page);
    const lines = () =>
      page.evaluate(() => {
        const a = document.getElementById('doc');
        const r = a.getBoundingClientRect();
        const origin = { x: r.left + parseFloat(getComputedStyle(a).paddingLeft), y: r.top };
        return [...a.querySelectorAll(':scope > :is(h1, p, ul, ol)')].map((block) => {
          const range = document.createRange();
          range.selectNodeContents(block);
          return [...range.getClientRects()].filter((b) => b.width > 0).map((b) => [b.left - origin.x, b.top - origin.y, b.width, b.height].map((n) => Math.round(n * 4) / 4).join(' '));
        });
      });
    await place(page, 'centred');
    const centred = await lines();
    assert.ok(centred.flat().length > 6, `there are lines to compare: ${centred.flat().length}`);
    for (const value of ['offset', 'left', 'centred']) {
      await place(page, value);
      assert.deepEqual(await lines(), centred, `${value} sets the same lines as Centred`);
    }
  });
});

test('config.toml `column` reaches the page; a value it does not know keeps Offset', async () => {
  await withFrame({ files: FILES, open: ['/r/prose.md'], config: 'column = "left"\n', viewport: { width: 1440, height: 900 } }, async (page) => {
    await typesetIdle(page);
    const g = await geometry(page);
    assert.equal(g.place, 'left');
    assert.ok(Math.abs(g.leftGap - (g.gutter + 2.5 * g.em)) <= 1, `Left from config.toml: ${JSON.stringify(g)}`);
  });
  await withFrame({ files: FILES, open: ['/r/prose.md'], config: 'column = "middle"\n', viewport: { width: 1440, height: 900 } }, async (page) => {
    await typesetIdle(page);
    assert.equal((await geometry(page)).place, 'offset');
  });
});

test('pictures stay centred in their pane whatever the place', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await withFrame({ files: { ...FILES, '/r/dot.png': png }, open: ['/r/prose.md'], viewport: { width: 1920, height: 900 } }, async (page) => {
    await place(page, 'offset');
    await page.evaluate(() => window.__marxyHandle.open('/r/dot.png'));
    await page.waitForFunction(() => document.querySelector('.marxy-viewer-mount:not([hidden]) img'));
    const { left, right } = await page.evaluate(() => {
      const img = document.querySelector('.marxy-viewer-mount:not([hidden]) img').getBoundingClientRect();
      const stage = document.querySelector('.marxy-viewer-mount:not([hidden])').getBoundingClientRect();
      return { left: img.left - stage.left, right: stage.right - img.right };
    });
    assert.ok(Math.abs(left - right) <= 2, `the picture is centred: ${left} and ${right}`);
  });
});
