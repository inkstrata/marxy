import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, slotsUntilReset, fromGetUsage, localParts, zonedTime } from './governor.mjs';
import { withPresence } from './presence.mjs';

// Late November 2026 is standard time in Los Angeles, UTC-8. 24 Nov is a Tuesday, 26 a Thursday,
// 27 a Friday, 28 a Saturday.
const la = (s) => new Date(`${s}-08:00`);
const iso = (s) => la(s).toISOString();
const usage = ({ five = 0, resets = null, weekly = 10 } = {}) => ({
  fiveHour: { pct: five, resetsAt: resets }, weekly: { pct: weekly, resetsAt: null }, fable: { pct: 0 },
});

test('zone helpers read and build Los Angeles wall time', () => {
  const p = localParts(la('2026-11-24T09:30:00'));
  assert.deepEqual([p.hour, p.minute, p.weekday], [9, 30, 2]);
  assert.equal(zonedTime(2026, 11, 24, 14, 0).toISOString(), iso('2026-11-24T14:00:00'));
  // Across the March change the offset is still right.
  assert.equal(zonedTime(2026, 3, 9, 14, 0).toISOString(), '2026-03-09T21:00:00.000Z');
});

const cases = [
  { name: 'owner window at 15:00', now: '2026-11-24T15:00:00', usage: usage(), want: { allowed: false, reason: 'owner window' } },
  { name: 'new block at 09:30 would end 14:30', now: '2026-11-24T09:30:00', usage: usage(),
    want: { allowed: false, reason: 'a new block would reach the owner window' } },
  { name: 'active block ending 13:50 stops there', now: '2026-11-24T10:00:00',
    usage: usage({ five: 20, resets: iso('2026-11-24T13:50:00') }),
    want: { allowed: true, stopAt: iso('2026-11-24T13:50:00') } },
  { name: 'active block ending 08:00 leaves room for one more', now: '2026-11-24T05:00:00',
    usage: usage({ five: 20, resets: iso('2026-11-24T08:00:00') }),
    want: { allowed: true, stopAt: iso('2026-11-24T14:00:00') } },
  { name: 'active block ending 15:00', now: '2026-11-24T10:00:00',
    usage: usage({ five: 20, resets: iso('2026-11-24T15:00:00') }),
    want: { allowed: false, reason: 'block reaches the owner window' } },
  { name: 'after midnight a block ending before 14:00 is fine', now: '2026-11-24T00:20:00', usage: usage(),
    want: { allowed: true, stopAt: iso('2026-11-24T14:00:00'), noNewAgents: false } },
  { name: '5-hour soft', now: '2026-11-24T00:20:00', usage: usage({ five: 76, resets: iso('2026-11-24T03:00:00') }),
    want: { allowed: true, noNewAgents: true } },
  { name: '5-hour hard', now: '2026-11-24T00:20:00', usage: usage({ five: 85, resets: iso('2026-11-24T03:00:00') }),
    want: { allowed: false, reason: '5-hour hard stop' } },
  { name: 'Saturday night share', now: '2026-11-28T00:20:00', usage: usage({ weekly: 2 }), owner: 2,
    want: { allowed: true, sweep: false, reservePct: 58, headroomPct: 40, allowancePct: Math.round((40 / 14) * 10) / 10 } },
  { name: 'unknown owner usage counts as none, keeping the whole share in reserve', now: '2026-11-28T00:20:00', usage: usage({ weekly: 30 }),
    want: { reservePct: 60, headroomPct: 10 } },
  { name: 'Thursday sweep', now: '2026-11-26T01:00:00', usage: usage({ weekly: 20 }), owner: 10,
    want: { allowed: true, sweep: true, reservePct: 30, headroomPct: 50, allowancePct: 50 } },
  { name: 'Friday sweep', now: '2026-11-27T09:00:00', usage: usage({ weekly: 40 }), owner: 30,
    want: { allowed: true, sweep: true, reservePct: 15, headroomPct: 45, allowancePct: 45 } },
  { name: 'no headroom', now: '2026-11-24T00:20:00', usage: usage({ weekly: 90 }),
    want: { allowed: false, reason: 'weekly reserve', reservePct: 60, headroomPct: -50 } },
  { name: 'blind still keeps the window', now: '2026-11-24T16:00:00', usage: null,
    want: { allowed: false, reason: 'owner window', blind: true } },
  { name: 'blind refuses a block into the window', now: '2026-11-24T10:00:00', usage: null,
    want: { allowed: false, blind: true } },
  { name: 'blind runs under caps', now: '2026-11-24T00:20:00', usage: null,
    want: { allowed: true, blind: true, allowancePct: null, stopAt: iso('2026-11-24T03:20:00') } },
];

// The research queue's "run now" profile: any hour, a 60/70 five-hour line, three hours at most.
const now = (c) => decide({ now: la('2026-11-24T15:00:00'), usage: usage({ five: c, resets: iso('2026-11-24T17:00:00') }), profile: 'research-now' });
test('research-now runs in the owner window while the five-hour meter is low', () => {
  const d = now(20);
  assert.equal(d.allowed, true);
  assert.equal(d.noNewAgents, false);
  assert.equal(d.stopAt, iso('2026-11-24T18:00:00'));
  assert.equal(decide({ now: la('2026-11-24T15:00:00'), usage: usage(), profile: 'night' }).reason, 'owner window');
});
test('research-now with no usage reading is refused', () => {
  const d = decide({ now: la('2026-11-24T15:00:00'), usage: null, profile: 'research-now' });
  assert.deepEqual([d.allowed, d.reason], [false, 'research-now needs a usage reading']);
});
test('research-now has a 60 and 70 line', () => {
  assert.equal(now(59).noNewAgents, false);
  assert.equal(now(61).noNewAgents, true);
  assert.deepEqual([now(71).allowed, now(71).reason], [false, '5-hour hard stop']);
});
test('research-now keeps the weekly reserve, and an unknown profile is the default', () => {
  assert.equal(decide({ now: la('2026-11-24T15:00:00'), usage: usage({ weekly: 90 }), profile: 'research-now' }).reason, 'weekly reserve');
  assert.equal(decide({ now: la('2026-11-24T00:20:00'), usage: usage({ five: 76 }), profile: 'whatever' }).noNewAgents, true);
});
// A Marxy run the owner started by asking never refuses: only the 5-hour lines pace it once it runs.
test('now is always allowed: weekly reserve, no reading and the hard line do not refuse it', () => {
  const at = (u) => decide({ now: la('2026-11-24T15:00:00'), usage: u ?? null, profile: 'now' });
  const over = at(usage({ weekly: 90 }));
  assert.deepEqual([over.allowed, over.headroomPct < 0, over.allowancePct, over.reservePct], [true, true, null, 60]);
  const blind = at(null);
  assert.deepEqual([blind.allowed, blind.blind, blind.stopAt], [true, true, iso('2026-11-24T18:00:00')]);
  const hard = at(usage({ five: 71, resets: iso('2026-11-24T17:00:00') }));
  assert.deepEqual([hard.allowed, hard.noNewAgents, hard.reason], [true, true, '5-hour hard line reached: carry-over and reading only']);
  // The Friday final sweep (27 Nov, 19:58, after its stop time) does not refuse it either.
  assert.equal(decide({ now: la('2026-11-27T19:58:00'), usage: null, profile: 'now' }).allowed, true);
});
test('research-now keeps refusing on the weekly reserve, a missing reading and the hard line', () => {
  const rn = (u) => decide({ now: la('2026-11-24T15:00:00'), usage: u, profile: 'research-now' });
  assert.equal(rn(usage({ weekly: 90 })).allowed, false);
  assert.equal(rn(null).allowed, false);
  assert.equal(rn(usage({ five: 71, resets: iso('2026-11-24T17:00:00') })).allowed, false);
});
// A Marxy run the owner started by asking: the same rules as research-now, at any hour.
test('now runs in the owner window on the research-now line, and needs a usage reading', () => {
  const at = (five, u = usage({ five, resets: iso('2026-11-24T17:00:00') })) => decide({ now: la('2026-11-24T15:00:00'), usage: u, profile: 'now' });
  assert.deepEqual([at(20).allowed, at(20).stopAt], [true, iso('2026-11-24T18:00:00')]);
  assert.equal(at(61).noNewAgents, true);

  // A morning run started by asking may run into the afternoon: the 14:00 block rule is the night's, not the owner's.
  assert.equal(decide({ now: la('2026-11-24T11:00:00'), usage: usage(), profile: 'now' }).allowed, true);
});

for (const c of cases) {
  test(`decide: ${c.name}`, () => {
    const d = decide({ now: la(c.now), usage: c.usage, ownerUsedPct: c.owner ?? null });
    assert.deepEqual(Object.keys(d).sort(),
      ['allowancePct', 'allowed', 'blind', 'headroomPct', 'noNewAgents', 'reason', 'reservePct', 'stopAt', 'sweep']);
    for (const [k, v] of Object.entries(c.want)) assert.deepEqual(d[k], v, k);
    if (c.usage === null && d.allowed) assert.match(d.reason, /2 builders for 3 hours/);
  });
}

test('slotsUntilReset counts slots up to Friday 14:00', () => {
  assert.equal(slotsUntilReset(la('2026-11-28T00:20:00')), 14);
  assert.equal(slotsUntilReset(la('2026-11-28T03:00:00')), 14, 'a slot begun within three hours still counts');
  assert.equal(slotsUntilReset(la('2026-11-28T04:00:00')), 13);
  assert.equal(slotsUntilReset(la('2026-11-27T09:00:00')), 1);
  assert.equal(slotsUntilReset(la('2026-11-27T16:00:00')), 1, 'never below one');
  assert.equal(slotsUntilReset(la('2026-11-27T21:00:00')), 14, 'after the reset the next week counts');
});

test('fromGetUsage reads the plan windows', () => {
  const u = fromGetUsage({ windows: [
    { label: '5-hour limit', percentUsed: 12, resetsAt: '2026-11-24T11:00:00Z' },
    { label: 'Weekly · All Models', percentUsed: 33, resetsAt: null },
    { label: 'Weekly · Fable', percentUsed: 4, resetsAt: null },
  ] });
  assert.deepEqual(u, {
    fiveHour: { pct: 12, resetsAt: '2026-11-24T11:00:00Z' }, weekly: { pct: 33, resetsAt: null }, fable: { pct: 4 },
  });
  assert.equal(fromGetUsage(null), null);
  assert.equal(fromGetUsage({ windows: [{ label: '5-hour limit', percentUsed: 1 }] }), null);
});

// Friday 27 Nov 14:00 to 20:00 is the final sweep: no owner window, a 75/90 five-hour line, a flat 2% weekly reserve.
const fri = (t, u, profile) => decide({ now: la(`2026-11-27T${t}`), usage: u, profile });
test('final sweep: the five-hour line is 75 soft and 90 hard', () => {
  const ok = fri('15:00:00', usage({ five: 80, resets: iso('2026-11-27T18:00:00') }));
  assert.deepEqual([ok.allowed, ok.noNewAgents, ok.finalSweep], [true, true, true]);
  assert.equal(fri('15:00:00', usage({ five: 74, resets: iso('2026-11-27T18:00:00') })).noNewAgents, false);
  const hard = fri('15:00:00', usage({ five: 90, resets: iso('2026-11-27T18:00:00') }));
  assert.deepEqual([hard.allowed, hard.reason], [false, '5-hour hard stop']);
  // 85 is the hard line on other days; in the final sweep it only stops new agents.
  const at85 = fri('15:00:00', usage({ five: 85, resets: iso('2026-11-27T18:00:00') }));
  assert.deepEqual([at85.allowed, at85.noNewAgents], [true, true]);
  assert.equal(fri('15:00:00', usage({ five: 89.9, resets: iso('2026-11-27T18:00:00') })).allowed, true);
});
test('final sweep: nothing starts from the 19:55 stop until the reset', () => {
  assert.equal(fri('19:54:00', usage({ weekly: 40 })).allowed, true);
  for (const t of ['19:55:00', '19:59:00']) {
    const d = fri(t, usage({ weekly: 40 }));
    assert.deepEqual([d.allowed, d.reason, d.finalSweep], [false, 'final sweep has ended', true], t);
  }
  const next = fri('20:00:00', usage({ weekly: 5 }));
  assert.deepEqual([next.finalSweep, next.reason], [undefined, 'owner window']);
});
test('final sweep: a flat 2% reserve, and nothing at 98% weekly', () => {
  const d = fri('15:00:00', usage({ weekly: 50 }));
  assert.deepEqual([d.allowed, d.allowancePct, d.reservePct, d.stopAt, d.reason],
    [true, 48, 2, iso('2026-11-27T19:55:00'), 'final sweep: spend what is left before the 20:00 reset']);
  assert.equal(fri('15:00:00', usage({ weekly: 98 })).allowed, false);
  assert.equal(fri('15:00:00', usage({ weekly: 99 })).reason, 'weekly reserve');
});
test('final sweep starts at 14:00 sharp and the new week starts at 20:00', () => {
  // Before 14:00 the old rules still hold: here a fresh block would run into the owner's window.
  const before = fri('13:59:00', usage({ weekly: 40 }));
  assert.deepEqual([before.finalSweep, before.reason], [undefined, 'a new block would reach the owner window']);
  const sweep = fri('13:00:00', usage({ five: 20, resets: iso('2026-11-27T13:30:00'), weekly: 40 }));
  assert.deepEqual([sweep.sweep, sweep.finalSweep, sweep.allowed], [true, undefined, true]);
  assert.equal(fri('14:00:00', usage({ weekly: 40 })).finalSweep, true);
  const after = fri('20:00:00', usage({ weekly: 5 }));
  assert.deepEqual([after.finalSweep, after.reason], [undefined, 'owner window']);
});
test('final sweep without a usage reading is refused', () => {
  const d = fri('15:00:00', null);
  assert.deepEqual([d.allowed, d.reason, d.blind], [false, 'final sweep needs a usage reading', true]);
});
test('final sweep: research-now follows the same caps', () => {
  const d = fri('15:00:00', usage({ five: 80, resets: iso('2026-11-27T18:00:00') }), 'research-now');
  assert.deepEqual([d.allowed, d.noNewAgents, d.stopAt], [true, true, iso('2026-11-27T19:55:00')]);
  assert.equal(fri('15:00:00', usage({ five: 65 }), 'research-now').noNewAgents, false);
  assert.equal(fri('15:00:00', usage({ five: 90 }), 'research-now').allowed, false);
});
test('final sweep: a research-now decision with the owner at the machine', () => {
  const busy = { busy: true, why: ['input 1 min ago'] };
  const d = withPresence(fri('15:00:00', usage({ five: 50, weekly: 40 }), 'research-now'), busy, 'research-now');
  assert.deepEqual([d.allowed, d.finalSweep, d.lightOnly, d.noNewAgents, d.allowancePct, d.stopAt],
    [true, true, undefined, false, 58, iso('2026-11-27T19:55:00')]);
  const night = withPresence(fri('15:00:00', usage({ five: 50, weekly: 40 }), 'night'), busy, 'night');
  assert.deepEqual([night.allowed, night.lightOnly], [true, true]);
  const late = withPresence(fri('19:56:00', usage({ five: 50, weekly: 40 }), 'research-now'), busy, 'research-now');
  assert.deepEqual([late.allowed, late.reason], [false, 'final sweep has ended']);
});
test('slotsUntilReset stays at one through the final sweep', () => {
  for (const t of ['14:00:00', '19:59:00']) assert.equal(slotsUntilReset(la(`2026-11-27T${t}`)), 1);
});

test('a get_usage plan object (with its own plan: "Max" field) is read, not mistaken for a wrapper', async () => {
  const { execFileSync } = await import('node:child_process');
  const { writeFileSync, mkdtempSync } = await import('node:fs');
  const { join } = await import('node:path');
  const os = await import('node:os');
  const dir = mkdtempSync(join(os.tmpdir(), 'usage-'));
  const file = join(dir, 'plan.json');
  writeFileSync(file, JSON.stringify({ status: 'ok', plan: 'Max', windows: [
    { label: '5-hour limit', percentUsed: 37, resetsAt: '2026-11-28T11:10:00Z' },
    { label: 'Weekly · all models', percentUsed: 9, resetsAt: '2026-12-05T04:00:00Z' } ] }));
  const env = { ...process.env, MARXY_STATE_DIR: join(dir, 'state') };
  const out = execFileSync(process.execPath, [new URL('../auto.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'usage', '--json', file], { env, encoding: 'utf8' });
  assert.equal(JSON.parse(out).blind, false);
});

test('a now run always starts, past the hard line too', () => {
  const d = decide({ now: la('2026-12-19T15:00:00'), usage: usage({ five: 95 }), profile: 'now' });
  assert.deepEqual([d.allowed, d.noNewAgents], [true, true]);
});

// 23 Dec 2026 is a Wednesday, 24 a Thursday, 25 a Friday.
test('boost: any hour on 23 and 24 December, a flat 2% reserve, 80 soft and 90 hard, five hours a run', () => {
  const at = (s, u, profile) => decide({ now: la(s), usage: u, profile });
  const d = at('2026-12-23T16:00:00', usage({ weekly: 60 }));
  assert.deepEqual([d.allowed, d.boost, d.reservePct, d.allowancePct, d.stopAt, d.reason],
    [true, true, 2, 38, iso('2026-12-23T21:00:00'), 'boost: spend the headroom on Marxy']);
  assert.deepEqual([79, 80].map((five) => at('2026-12-24T03:00:00', usage({ five })).noNewAgents), [false, true]);
  assert.deepEqual([89, 90].map((five) => at('2026-12-24T03:00:00', usage({ five })).allowed), [true, false]);
  assert.equal(at('2026-12-24T03:00:00', usage({ weekly: 98 })).reason, 'weekly reserve');
  assert.equal(at('2026-12-24T03:00:00', null).reason, 'boost needs a usage reading');
});

test('boost: it starts and ends at midnight, and no run goes past its end', () => {
  const at = (s, profile) => decide({ now: la(s), usage: usage(), profile });
  assert.equal(at('2026-12-24T21:00:00').stopAt, iso('2026-12-25T00:00:00'));
  assert.deepEqual(['2026-12-22T23:59:59', '2026-12-23T00:00:00', '2026-12-24T23:59:59', '2026-12-25T00:00:00'].map((s) => at(s).boost), [undefined, true, true, undefined]);
  assert.equal(at('2026-12-25T00:00:00', 'now').stopAt, iso('2026-12-25T03:00:00'));
  assert.equal(at('2026-12-23T16:00:00', 'research-now').boost, undefined);
});

test('boost: a now run takes its lines and is never refused', () => {
  const at = (u) => decide({ now: la('2026-12-23T19:00:00'), usage: u, profile: 'now' });
  const d = at(usage({ five: 65, weekly: 60 }));
  assert.deepEqual([d.allowed, d.boost, d.noNewAgents, d.allowancePct, d.stopAt], [true, true, false, 38, iso('2026-12-24T00:00:00')]);
  for (const u of [usage({ five: 95 }), usage({ weekly: 99 })]) assert.deepEqual([at(u).allowed, at(u).noNewAgents], [true, true]);
  assert.deepEqual([at(null).allowed, at(null).blind], [true, true]);
  // The owner at the machine turns it to light work, not off.
  const p = withPresence(d, { busy: true, why: ['input 0 min ago'] }, 'now');
  assert.deepEqual([p.allowed, p.lightOnly], [true, true]);
});
