import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, tableRows, age, lastRuns, gatePass, withRecorded } from './dashboard.mjs';
import { needsBuilder } from './next.mjs';

const now = '2026-11-28T18:00:00Z';
const todo = [
  '## Waiting on the owner', '', '| # | What | Where |', '| --- | --- | --- |',
  `| R2 | ${'x'.repeat(150)} | GitHub |`, '', '## Later',
].join('\n');

const fixture = {
  now,
  queue: {
    week: '2026-11-27',
    rows: tableRows('## Queue\n\n| # | Rows | Piece | Size | Branch |\n| --- | --- | --- | --- | --- |\n| 1 | F1 | Alpha | S | `alpha` |\n| 2 | F2 | Beta | M | `beta` |\n| 3 | F3 | Gamma | L | `gamma` |\n', 'Queue'),
  },
  prs: [
    { number: 50, title: 'Beta work', headRefName: 'agent/beta', merge: false, reasons: ['no approval of the current head'] },
    { number: 51, title: 'Docs', headRefName: 'agent/docs', merge: false, reasons: ['waits for the owner: CODEOWNERS paths docs/a.md'] },
  ],
  merged: [
    { number: 40, title: 'Alpha landed', headRefName: 'agent/alpha', mergedAt: '2026-11-28T10:00:00Z' },
    { number: 39, title: 'Old', headRefName: 'agent/old', mergedAt: '2026-11-10T10:00:00Z' },
  ],
  waitingOnOwner: tableRows(todo, 'Waiting on the owner'),
  ci: { conclusion: 'success', createdAt: '2026-11-28T15:00:00Z' },
  devices: {
    windows: { os: 'windows', finishedAt: '2026-11-28T14:30:00Z', install: { ok: true }, verify: { ok: false }, reruns: [{ file: 'a', verdict: 'real' }, { file: 'b', verdict: 'load' }] },
    macos: { os: 'macos', finishedAt: '2026-11-28T16:00:00Z', install: { ok: true }, slept: true },
  },
  clean: { windows: { at: '2026-11-26T18:00:00Z', removed: 3, archived: 1 } },
  usage: { at: '2026-11-28T17:30:00Z', usage: { fiveHour: { pct: 12 }, weekly: { pct: 41.25 }, fable: { pct: 3 } } },
  budget: { autoPct: 6, ownerPct: 35.25, totalPct: 41.25 },
  jobs: [{ id: 'night', kind: 'agent', when: '20 0 * * *' }, { id: 'tick', kind: 'script', when: '*/30 * * * *' }],
};

test('render lays out the sections in order with live queue state', () => {
  const md = render(fixture);
  const order = ['# Marxy dashboard', '## Last runs', '## Next up', '## Changelog', '## Waiting for you', '## Health', '## Budget'].map((h) => md.indexOf(h));
  assert.ok(order.every((n, i) => n >= 0 && (i === 0 || n > order[i - 1])), 'sections in order');
  assert.match(md, /Week of 2026-11-27/);
  assert.match(md, /Alpha \(S\): merged #40/);
  assert.match(md, /Beta \(M\): PR #50 open \(no approval/);
  assert.match(md, /Gamma \(L\): not started/);
  assert.match(md, /\*\*2026-11-28\*\*\n- #40 Alpha landed/);
  assert.doesNotMatch(md, /#39 Old/);
  assert.match(md, /PR #51 Docs: waits for the owner/);
  assert.match(md, /- R2 x{90,100}\.\.\./);
  assert.ok(md.includes('- macos: inconclusive (slept)'));
  assert.ok(md.includes('- windows: ok, verify failed (1 real reds)'));
  assert.match(md, /- linux: no data yet/);
  assert.match(md, /automation this week: 6%/);
  assert.doesNotMatch(md, /41\.\d*%/, 'the owner\'s weekly meter stays off the public issue');
  assert.doesNotMatch(md, /owner 35/, 'the owner\'s share stays off the public issue');
  assert.match(md, /night 20 0 \* \* \*/);
  assert.doesNotMatch(md, /tick/);
});

test('render tolerates missing data', () => {
  const md = render({ now, prs: [], merged: [], queue: null, jobs: [] });
  assert.match(md, /Week of no plan yet/);
  assert.match(md, /## Next up\nnone/);
  assert.match(md, /## Changelog\nnone/);
  assert.match(md, /## Waiting for you\nnone/);
  assert.match(md, /- windows: no data yet/);
  assert.match(md, /last usage reading: none yet/);
});

test('age words', () => {
  assert.equal(age('2026-11-28T17:30:00Z', now), '30m');
  assert.equal(age('2026-11-28T12:00:00Z', now), '6h');
  assert.equal(age('2026-11-20T12:00:00Z', now), '8d');
  assert.equal(age(null, now), 'no data');
});

test('Last runs gives one line per job with a link, or says no run yet', () => {
  const files = ['2026-11-27-night.md', '2026-11-28-night.md', '2026-11-28-day.md'];
  const text = {
    '2026-11-28-night.md': ['night-20261128-0020: queue 2 unstarted, ready rows 4, hunt yield 0 confirmed, stopped: queue empty', '- more'].join('\n'),
    '2026-11-28-day.md': '# day-20261128-0845: stopped: not allowed',
  };
  const runs = lastRuns(files, (f) => text[f]);
  assert.equal(runs.length, 6);
  assert.equal(runs[0].file, '2026-11-28-night.md');
  assert.equal(runs[1].line, 'day-20261128-0845: stopped: not allowed');
  const md = render({ ...fixture, lastRuns: runs });
  const section = md.slice(md.indexOf('## Last runs'), md.indexOf('## Next up'));
  assert.ok(section.includes('- night: night-20261128-0020: queue 2 unstarted'));
  assert.ok(section.includes('(today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-11-28-night.md))'));
  assert.ok(section.includes('- now: no run yet') && section.includes('- friday: no run yet') && section.includes('- plan: no run yet') && section.includes('- cloud: no run yet'));
  assert.ok(md.indexOf('# Marxy dashboard') < md.indexOf('## Last runs'));
});

test('Asks shows each open ask with its state, before Next up', () => {
  const md = render({ ...fixture, asks: [{ number: 7, title: 'Make the tab bar scroll', held: false }, { number: 8, title: 'Beta follow-up', held: false }, { number: 9, title: 'Rethink saving', held: true }],
    prs: [...fixture.prs, { number: 61, title: 'ask', headRefName: 'agent/ask-8', merge: true, reasons: [] }] });
  assert.ok(md.indexOf('## Asks') > 0 && md.indexOf('## Asks') < md.indexOf('## Next up'));
  assert.match(md, /- #7 Make the tab bar scroll: not started/);
  assert.match(md, /- #8 Beta follow-up: PR #61 open \(ready to merge\)/);
  assert.match(md, /- #9 Rethink saving: held \(label hold\)/);
  assert.match(render(fixture), /## Asks\nnone/);
});

test('Waiting for you leads with the open plan pull request', () => {
  const out = render({ ...fixture, prs: [...fixture.prs, { number: 60, title: 'plan(week)', headRefName: 'agent/plan-2026-12-04', merge: false, reasons: [] }] });
  assert.match(out, /## Waiting for you\n- Decisions to tick in the plan: #60/);
});

const judged = (number, merge, reasons = []) => ({ number, merge, reasons, headRefName: `agent/p${number}` });
const RED = 'red once merged with main: check-lines: 12 lines, over 10';
const pass = (prs, { red = [], refused = [], dry = false } = {}) => {
  const [asked, sent] = [[], []];
  const rows = [...gatePass(prs, { dry, hold: (p) => { asked.push(p.number); return red.includes(p.number) ? RED : null; },
    send: (p) => { if (refused.includes(p.number)) throw new Error('409 head moved\nmore'); sent.push(p.number); } })];
  return { asked, sent, rows: rows.map((r) => [r.number, r.merge, ...r.reasons]), last: rows };
};
const FOUR = [judged(1, false, ['draft']), judged(2, true), judged(3, true), judged(4, true)];

test('a pull request whose merged tree is red is not merged, and the next one is', () => {
  const r = pass(FOUR, { red: [2] });
  assert.deepEqual(r.asked, [2, 3], 'not the draft, and nothing behind the one that merged');
  assert.deepEqual(r.sent, [3]);
  assert.deepEqual(r.rows, [[1, false, 'draft'], [2, false, RED], [3, true], [4, false, 'one merge per tick']]);
  assert.equal(needsBuilder(r.last[1]), true, 'a run is told to repair it');
});

test('a merge that GitHub refuses lets the next one in, whose merged tree is asked about too', () => {
  const r = pass(FOUR, { refused: [2], red: [3] });
  assert.deepEqual([r.asked, r.sent], [[2, 3, 4], [4]]);
  assert.deepEqual(r.rows[1], [2, false, 'merge failed: 409 head moved']);
});

test('a dry pass says the same and merges nothing', () => {
  assert.deepEqual(pass(FOUR, { red: [2], dry: true }), { ...pass(FOUR, { red: [2] }), sent: [] });
});

test('the status and the dashboard show what the merge last found for the same head, and ask nothing themselves', () => {
  const at = (number, head, merge = true) => ({ ...judged(number, merge, merge ? [] : ['draft']), title: `P${number}`, headRefOid: head });
  const row = (number, head, ...reasons) => ({ number, head, merge: false, reasons });
  const log = [row(1, 'a', RED), row(2, 'old', RED), row(3, 'c', RED), row(3, 'c', 'one merge per tick'), row(4, 'd', RED), { number: 5, reasons: [RED] }];
  const out = withRecorded([at(1, 'a'), at(2, 'new'), at(3, 'c'), at(4, 'd', false), at(5, 'e')], log);
  assert.deepEqual(out.map((p) => p.reasons), [[RED], [], [], ['draft'], []]);
  assert.deepEqual(out.map((p) => p.merge), [false, true, true, false, true]);
});

test('a red merged tree waits for a builder and not for the owner, whatever its words; one that could not be checked does', () => {
  const held = (number, reason) => ({ ...judged(number, false, [reason]), title: `P${number}` });
  const md = render({ ...fixture, prs: [held(70, 'red once merged with main: check-text-owner: ✗ x'), held(71, 'conflicts with main in work/plan.md'), held(72, 'merged tree not checked: over the limit of 120 s')] });
  const section = md.slice(md.indexOf('## Waiting for you'), md.indexOf('## Health'));
  assert.deepEqual(section.match(/#7\d/g), ['#72']);
});
