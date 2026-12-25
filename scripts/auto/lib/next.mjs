// What a run should do next. nextSteps() is pure; the rest turns the repository into its facts.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { localParts, POLICY } from './governor.mjs';
import { lastReset } from './merge-policy.mjs';
import { readJsonl } from './state.mjs';

const TOP_UP_ROWS = 2;
// In ten days of December four hunts added 104 rows, and the tracker went from 26 to 188: past this many open bug rows,
// finding more is not fixing more.
export const HUNT_BACKLOG = 40;
const ID = /\b[A-Z]{1,3}\d+\b/g;
// A row waits only when it names the row it waits on; the bare word "after" in prose means nothing. The name may be a
// list ("after E22, L22 and L33"), and every row in it counts.
const WAITS = /\b(?:[Aa]fter|[Ww]aits for|[Ww]ith) ([A-Z]{1,3}\d+\b(?:(?:, and |, | and )[A-Z]{1,3}\d+\b)*)/g;
const NEEDS_BUILDER = /^changes requested|^failed checks|merge state is (BEHIND|DIRTY|CONFLICTING)/;
const TUESDAY = 2;

// An empty queue used to mean "stop" and a night did nothing; now it means "look for work", in a fixed order.
// Skipping is still the right answer when nothing is needed.
export function nextSteps(f) {
  // Without GitHub the unstarted pieces cannot be told from started ones, so nothing starts blind.
  if (f.offline) return [{ step: 'stop', reason: 'GitHub unreachable' }];
  const steps = [];
  const [prs, unstarted, ready] = [f.prsNeedingBuilder || [], f.queueUnstarted || [], f.readyRows || []];
  if (prs.length) steps.push({ step: 'carry-over', reason: `${prs.length} pull request(s) need a builder`, prs });
  // The owner's asks come before the week's queue: the plan was made without them, and they were asked for by name.
  if (f.asksUnstarted?.length) steps.push({ step: 'ask', reason: `${f.asksUnstarted.length} unstarted ask(s) from the owner`, asks: f.asksUnstarted });
  if (unstarted.length) steps.push({ step: 'queue', reason: `${unstarted.length} unstarted piece(s) in the week's queue`, pieces: unstarted });
  // A run that has already topped up does not do it twice: the rows it took are in flight.
  if (unstarted.length < 2 && ready.length && !f.topUpsThisRun) {
    steps.push({ step: 'top-up', reason: `only ${unstarted.length} unstarted piece(s), ${ready.length} ready row(s)${f.sweep ? ' (sweep)' : ''}`, rows: ready.slice(0, TOP_UP_ROWS) });
  }
  const quiet = f.daysSinceHunt == null || f.daysSinceHunt >= 2;
  const backlogged = (f.bugRows || 0) >= HUNT_BACKLOG;
  // Tuesday has its own full hunt, so a small one would only crowd it.
  if (!backlogged && f.weekday !== TUESDAY && ready.length < 3 && (f.huntsThisWeek || 0) < 2 && quiet && !f.smallHuntsThisRun) {
    steps.push({ step: 'small-hunt', reason: `only ${ready.length} ready row(s), ${f.huntsThisWeek || 0} hunt(s) this week, last hunt ${f.daysSinceHunt ?? 'never'} day(s) ago` });
  }
  // The day run must not hunt again after the night's hunt.
  if (!backlogged && f.weekday === TUESDAY && !f.huntToday) steps.push({ step: 'hunt', reason: "Tuesday's regular hunt" });
  if (!steps.length) {
    const none = backlogged ? `no hunt while ${f.bugRows} bug rows are open (limit ${HUNT_BACKLOG})` : 'no hunt due';
    const why = f.finalSweep || f.sweep ? `sweep night with no ready rows and ${none}` : `queue empty, no ready rows, ${none}`;
    steps.push({ step: 'stop', reason: why });
  }
  return steps;
}

/** The ids of every row still in the tracker, whatever its section: a row leaves the file when it lands or is dropped. */
export const openIds = (todoMd) => new Set([...String(todoMd).matchAll(/^\|\s*([A-Z]{1,3}\d+)\s*\|/gm)].map((m) => m[1]));

// A queue piece is unstarted when nothing in git or GitHub shows anyone began it. Its pull request may have used another
// branch name, so with the tracker's ids (`open`) a piece whose rows have all left the tracker has landed too. A piece
// that names no row, and an empty or unreadable tracker, are judged by the branch alone.
export function unstartedPieces(queueRows, openPRs, mergedPRs, branches, open = new Set()) {
  const landed = (rows) => { const ids = String(rows || '').match(ID) || []; return open.size > 0 && ids.length > 0 && !ids.some((id) => open.has(id)); };
  const head = (b) => { const s = String(b || '').replace(/`/g, '').trim(); return s.startsWith('agent/') ? s : `agent/${s}`; };
  return queueRows.filter((r) => r[4]).map((r) => ({ n: r[0], rows: r[1], branch: head(r[4]) }))
    .filter((p) => !landed(p.rows))
    .filter((p) => !openPRs.some((x) => x.headRefName === p.branch) && !mergedPRs.some((x) => x.headRefName === p.branch) && !branches.includes(p.branch));
}

// Rows in Next, Structure and Big files with an empty Branch cell that do not wait on a row still in the tracker.
export function readyRows(todoMd, sections = ['Next', 'Structure', 'Big files']) {
  const lines = String(todoMd).split(/\r?\n/);
  const open = openIds(todoMd);
  const waits = (text) => [...text.matchAll(WAITS)].some((m) => m[1].match(ID).some((id) => open.has(id)));
  const out = [];
  for (const name of sections) {
    const at = lines.findIndex((l) => l.trim().toLowerCase() === `## ${name}`.toLowerCase());
    if (at < 0) continue;
    const end = lines.findIndex((l, i) => i > at && l.startsWith('## '));
    for (const l of lines.slice(at + 1, end < 0 ? undefined : end)) {
      if (!l.trim().startsWith('|')) continue;
      const cells = l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (cells.length < 5 || /^(#|:?-+:?)$/.test(cells[0])) continue;
      if (cells[cells.length - 1] === '' && !waits(cells.slice(1).join(' '))) out.push({ id: cells[0], section: name, what: cells[1].slice(0, 120), why: cells[2] });
    }
  }
  // The README's "Order of work": data loss, then cause rows (most ids covered first), then S1 to S3; Array.sort is stable, so tracker order breaks ties.
  return out.sort((a, b) => rank(a) - rank(b));
}

/** Open rows a hunt or a report made: the tracker numbers them `B<n>`. */
export const bugRows = (todoMd) => (String(todoMd).match(/^\|\s*B\d+\s*\|/gm) || []).length;

const covered = (r) => (/^Covers:([^;]*)/i.exec(r.why || '')?.[1].match(/\b[A-Z]{1,4}-?\d+\b/g) || []).length;
// A cause row covers two or more ids; a single-id "Covers:" row is an ordinary row and ranks by its severity.
const rank = (r) => (/data loss|corruption/i.test(r.why) ? 0 : covered(r) >= 2 ? 1 - covered(r) / 1000 : 2 + Number(/\bS([123])\b/.exec(r.why || '')?.[1] ?? 4));

export const needsBuilder = (pr) => String(pr.headRefName).startsWith('agent/') && (pr.reasons || []).some((r) => NEEDS_BUILDER.test(r))
  && !(pr.reasons || []).some((r) => /^labelled hold|^draft/.test(r));

const ptDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: POLICY.tz }).format(d);
const dayNumber = (s) => Date.parse(`${s}T00:00:00Z`) / 86400e3;

// A hunt shows in three places: a note a run wrote, an open hunt pull request and a hunt folder on main. Each gives
// a Pacific calendar date (a folder's name already is one), and the dates are deduplicated, so one hunt counts once.
export function huntDates({ folders = [], runs = [], prs = [] }) {
  const named = folders.map((n) => /^(\d{4}-\d{2}-\d{2})-hunt-\d+/.exec(n)?.[1]);
  const noted = runs.filter((r) => r.event === 'note' && ['hunt', 'small-hunt', 'targeted-hunt'].includes(r.kind)).map((r) => ptDay(new Date(r.at)));
  const open = prs.filter((p) => p.createdAt && p.headRefName.startsWith('agent/hunt-')).map((p) => ptDay(new Date(p.createdAt)));
  return [...new Set([...named, ...noted, ...open].filter(Boolean))].sort();
}

// A hunt belongs to this week when its date is after the reset's date.
export function huntFacts(dates, now) {
  const today = ptDay(now);
  const since = ptDay(lastReset(now));
  return { daysSinceHunt: dates.length ? dayNumber(today) - dayNumber(dates.at(-1)) : null, huntsThisWeek: dates.filter((d) => d > since).length, huntToday: dates.includes(today) };
}

// Notes of this run only, counted from its start so an earlier run with the same id prefix never counts.
export function runCounts(rows, runId) {
  const starts = rows.map((r, i) => (r.event === 'start' && (!runId || r.run === runId) ? i : -1)).filter((i) => i >= 0);
  const mine = rows.slice(starts.length ? starts.at(-1) : 0).filter((r) => r.event === 'note' && (!runId || r.run === runId));
  const n = (kind) => mine.filter((r) => r.kind === kind).length;
  return { topUpsThisRun: n('top-up'), smallHuntsThisRun: n('small-hunt'), targetedHuntsThisRun: n('targeted-hunt') };
}

// A saved run state is resumable only for the same job, under 6 hours old, and while its run has not ended.
export function resumable(state, runs, job, now = Date.now()) {
  if (!state || state.job !== job || now - new Date(state.at) > 6 * 3600e3) return null;
  return runs.some((r) => r.event === 'end' && r.run === state.run) ? null : state;
}

function originBranches(root) {
  const git = (args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  try { return git(['ls-remote', '--heads', 'origin', 'agent/*']).split('\n').map((l) => l.split('refs/heads/')[1]).filter(Boolean); } catch { /* offline: use what was fetched last */ }
  try { return git(['for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin/agent']).split('\n').map((s) => s.replace(/^origin\//, '')).filter(Boolean); } catch { return []; }
}

// `collected` is the dashboard's collect() result: open PRs with the gate's reasons, merged PRs, the queue.
export function gatherFacts(collected, { root, now = new Date(), runId } = {}) {
  const read = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch { return ''; } };
  const runs = readJsonl('runs');
  const todo = read('work/todo.md');
  let hunts = [];
  try { hunts = fs.readdirSync(path.join(root, 'work', 'runs')); } catch { /* none yet */ }
  const queued = new Set((collected.queue?.rows || []).flatMap((r) => String(r[1]).split(/[^A-Za-z0-9]+/)));
  const l = localParts(now);
  const branches = originBranches(root);
  const finalSweep = l.weekday === POLICY.finalSweep.weekday && l.hour >= POLICY.finalSweep.from && l.hour < POLICY.finalSweep.until;
  return {
    prsNeedingBuilder: collected.prs.filter(needsBuilder).map((p) => ({ number: p.number, reason: p.reasons.find((r) => NEEDS_BUILDER.test(r)) })),
    queueUnstarted: unstartedPieces(collected.queue?.rows || [], collected.prs, collected.merged, branches, openIds(todo)),
    // An ask is a one-piece queue: issue #n builds on agent/ask-n; a held one waits for the owner.
    asksUnstarted: unstartedPieces((collected.asks || []).filter((a) => !a.held).map((a) => [`#${a.number}`, a.title, '', '', `ask-${a.number}`]), collected.prs, collected.merged, branches),
    // A row the week's queue already names is that piece's, not spare work.
    readyRows: readyRows(todo).filter((r) => !queued.has(r.id)),
    bugRows: bugRows(todo),
    ...huntFacts(huntDates({ folders: hunts, runs, prs: collected.prs }), now),
    ...runCounts(runs, runId),
    offline: !!collected.offline,
    weekday: l.weekday,
    sweep: l.weekday === 4 || (l.weekday === 5 && l.hour < POLICY.lastBlockEnd),
    finalSweep,
  };
}
