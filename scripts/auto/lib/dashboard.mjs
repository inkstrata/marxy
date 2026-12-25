// The standing dashboard: render() is pure Markdown from collected data; collect() gathers it.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as co from './codeowners.mjs';
import * as gh from './github.mjs';
import { lastReset, pacificDate, POLICY } from './governor.mjs';
import * as policy from './merge-policy.mjs';
import { mergedTreeHold, words } from './merged-tree.mjs';
import * as state from './state.mjs';

// The merged tree's own words name checks and files, which say nothing about who is waited for; a builder answers those.
const TREE_RED = /^red once merged|^conflicts with main/;
const OWNER_REASON = /owner|hold|reset|changes requested|review.*change|plan|^merged tree not checked/i;
const ptStamp = (d) => `${new Intl.DateTimeFormat('en-US', { timeZone: POLICY.tz, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(d))} PT`;

export function age(from, now) {
  const m = from ? Math.max(0, Math.round((new Date(now) - new Date(from)) / 60000)) : null;
  return m == null ? 'no data' : m < 60 ? `${m}m` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
}

const short = (s, n = 100) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}...` : s);
const brief = (reasons) => short((reasons || []).slice(0, 2).join('; '), 90);
const pct = (v) => (typeof v === 'number' ? `${Math.round(v * 10) / 10}%` : 'n/a');
// Cells of the first table under a heading, header and rule rows removed.
export function tableRows(markdown, heading) {
  const lines = String(markdown ?? '').split(/\r?\n/);
  // A heading ending in a space matches by its start ("Waiting on " finds the owner's section whatever its name).
  const want = `## ${heading}`.toLowerCase();
  const at = lines.findIndex((l) => (want.endsWith(' ') ? l.trim().toLowerCase().startsWith(want) : l.trim().toLowerCase() === want));
  if (at < 0) return [];
  const end = lines.findIndex((l, i) => i > at && l.startsWith('## '));
  return lines.slice(at + 1, end < 0 ? undefined : end).filter((l) => l.trim().startsWith('|'))
    .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
    .filter((cells) => !cells.every((c) => /^:?-+:?$/.test(c))).slice(1);
}

function queueState(branch, prs, merged) {
  const b = String(branch || '').replace(/`/g, '').trim();
  const head = b.startsWith('agent/') ? b : `agent/${b}`;
  const m = b && merged.find((p) => p.headRefName === head);
  const o = b && prs.find((p) => p.headRefName === head);
  if (m) return `merged #${m.number}`;
  if (o) return `PR #${o.number} open (${o.merge ? 'ready to merge' : brief(o.reasons) || 'held'})`;
  return 'not started';
}

const nextUp = (d) => (d.queue?.rows.length
  ? d.queue.rows.map((r) => `- ${r[0]} ${short(r[2] || '', 70)} (${r[3] || '?'}): ${queueState(r[4], d.prs, d.merged)}`) : ['none']);

// The owner's asks build on `agent/ask-<n>`, so their state reads like a queue piece's.
const asks = (d) => (d.asks?.length ? d.asks.map((a) => `- #${a.number} ${short(a.title, 70)}: ${a.held ? 'held (label hold)' : queueState(`ask-${a.number}`, d.prs, d.merged)}`) : ['none']);

function changelog(d) {
  const cutoff = new Date(d.now).getTime() - 7 * 86400e3;
  const rows = d.merged.filter((p) => new Date(p.mergedAt).getTime() >= cutoff).sort((a, b) => new Date(b.mergedAt) - new Date(a.mergedAt));
  const out = [];
  let day = '';
  for (const p of rows) {
    if (pacificDate(p.mergedAt) !== day) { day = pacificDate(p.mergedAt); out.push(`**${day}**`); }
    out.push(`- #${p.number} ${p.title}`);
  }
  return out.length ? out : ['none'];
}

function waiting(d) {
  const mine = (p) => (p.reasons || []).filter((r) => OWNER_REASON.test(r) && !TREE_RED.test(r));
  // The plan pull request's Decisions section is where the owner ticks answers, so it comes first.
  const plan = d.prs.find((p) => String(p.headRefName).startsWith('agent/plan-'));
  const out = plan ? [`- Decisions to tick in the plan: #${plan.number}`] : [];
  out.push(...d.prs.filter((p) => !p.merge && mine(p).length).map((p) => `- PR #${p.number} ${short(p.title, 60)}: ${brief(mine(p))}`));
  for (const r of d.waitingOnOwner || []) out.push(`- ${r[0]} ${short((r[1] || '').replace(/`/g, ''), 100)}`);
  return out.length ? out : ['none'];
}

// One line per device: the install check, the Windows verify and its reruns, and whether a sleep spoiled it.
function deviceLine(os, r, now) {
  if (!r) return `- ${os}: no data yet`;
  const state = r.slept ? 'inconclusive (slept)' : r.skipped?.length ? `partial (skipped ${r.skipped.join(', ')}: owner using the machine)` : r.install?.skipped ? `skipped (${r.install.skipped})` : r.install?.ok ? 'ok' : 'failed';
  const real = (r.reruns || []).filter((x) => x.verdict === 'real').length;
  const verify = r.verify ? `, verify ${r.verify.ok ? 'ok' : 'failed'}${real ? ` (${real} real reds)` : ''}` : '';
  const note = r.install?.notes ? `, ${short(String(r.install.notes), 70)}` : '';
  return `- ${os}: ${state}${verify}, ${age(r.finishedAt, now)} ago${note}`;
}

function health(d) {
  return [
    d.ci ? `- main CI: ${d.ci.conclusion || d.ci.status || 'unknown'}, ${age(d.ci.createdAt, d.now)} ago` : '- main CI: no data yet',
    ...['windows', 'macos', 'linux'].map((os) => deviceLine(os, d.devices?.[os], d.now)),
    ...['windows', 'macos', 'linux'].filter((os) => d.clean?.[os]).map((os) => `- last cleanup ${os}: ${age(d.clean[os].at, d.now)} ago`),
  ];
}

// The issue is public, so it shows only the automation's own spending and state; the owner's usage meters
// stay in the local state folder.
function budget(d) {
  const b = d.budget;
  const jobs = (d.jobs || []).filter((j) => j.kind === 'agent');
  return [
    d.usage?.at ? `- last usage reading: ${age(d.usage.at, d.now)} ago` : '- last usage reading: none yet (runs are blind until one exists)',
    b?.autoPct != null ? `- automation this week: ${pct(b.autoPct)} of the weekly limit` : '- automation this week: no data yet',
    jobs.length ? `- next agent runs: ${jobs.map((j) => `${j.id} ${j.when}`).join(', ')} (PT)` : '- next agent runs: none',
  ];
}

const REPO_URL = 'https://github.com/inkstrata/marxy/blob/auto-state/nights';
const JOB_KINDS = ['night', 'day', 'now', 'friday', 'plan', 'cloud'];

// The newest summary per job on the auto-state branch. Files are `<date>-<job>.md`, so a sort by name is a sort by day.
export function lastRuns(files, read) {
  return JOB_KINDS.map((job) => {
    const file = files.filter((f) => f.endsWith(`-${job}.md`)).sort().pop();
    const text = file ? read(file) : null;
    const first = text ? String(text).split(/\r?\n/).find((l) => l.trim()) : null;
    return { job, file, line: first ? first.replace(/^#+\s*/, '').trim() : null };
  });
}

function lastRunLines(d) {
  const day = (f) => /^\d{4}-\d{2}-\d{2}/.exec(f)?.[0];
  const ago = (f) => { const n = Math.round((new Date(pacificDate(d.now)) - new Date(day(f))) / 86400e3); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n}d ago`; };
  return (d.lastRuns?.length ? d.lastRuns : JOB_KINDS.map((job) => ({ job }))).map((r) => (r.file && day(r.file)
    ? `- ${r.job}: ${short(r.line || '(empty summary)', 140)} (${ago(r.file)}, [summary](${REPO_URL}/${r.file}))` : `- ${r.job}: no run yet`));
}

export function render(d) {
  const section = (title, lines) => [`## ${title}`, ...lines, ''];
  return [
    '# Marxy dashboard',
    `Updated ${ptStamp(d.now)}. Week of ${d.queue?.week || 'no plan yet'}.`,
    '',
    ...section('Last runs', lastRunLines(d)),
    ...section('Asks', asks(d)),
    ...section('Next up', nextUp(d)),
    ...section('Changelog', changelog(d)),
    ...section('Waiting for you', waiting(d)),
    ...section('Health', health(d)),
    ...section('Budget', budget(d)),
  ].join('\n');
}

export const firstLine = (e) => String(e.stderr || e.message).split('\n')[0];
const quiet = (f, fallback) => { try { return f(); } catch (e) { console.error(`dashboard: ${firstLine(e)}`); return fallback; } };

// Open PRs with the gate's verdict; shared by merge, status and the dashboard.
export async function evaluatedPRs({ root = state.ROOT, now = new Date() } = {}) {
  // The owner paths come from main as GitHub has it, never from a pull request or a stale checkout; if they
  // cannot be read the gate holds everything rather than treating every path as unowned.
  let rules = null;
  try {
    execFileSync('git', ['-C', root, 'fetch', '-q', 'origin', 'main'], { stdio: 'ignore' });
    rules = co.parseCodeowners(execFileSync('git', ['-C', root, 'show', 'origin/main:.github/CODEOWNERS'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    if (!rules.length) rules = null;
  } catch { /* held below */ }
  const lastResetAt = lastReset(now);
  // Read once for every pull request; a failure to read holds them all.
  let mainHold;
  try { mainHold = policy.mainRedReason(gh.mainCi({ completed: true })); } catch { mainHold = policy.mainRedReason(null, false); }
  return gh.listOpenPRs().map((p) => {
    const v = policy.evaluate(p, { now, ownerRules: rules || [], lastResetAt, mainHold });
    const extra = [];
    if (!rules) extra.push('CODEOWNERS on main could not be read');
    // GitHub's files API stops at 3,000 files, so a list that long may be missing an owner path.
    if (p.files.length >= 3000) extra.push('too many files to check every path');
    return extra.length ? { ...p, merge: false, reasons: [...v.reasons, ...extra] } : { ...p, ...v };
  });
}

/**
 * The last question of the gate: why the tree this merge would make holds it back, or null. What it compares is GitHub's
 * own word for both ends, fetched by id, because a clone's old `main` would pass a tree that nobody will get.
 * This runs the pull request's code, so only the merge asks it, and its dry run.
 */
export function treeHold(pr) {
  const main = () => gh.gh(['api', `repos/${gh.REPO}/commits/main`, '--jq', '.sha']).trim();
  try {
    const base = main();
    execFileSync('git', ['-C', state.ROOT, 'fetch', '-q', 'origin', base, pr.headRefOid], { stdio: ['ignore', 'ignore', 'pipe'] });
    // Another session can merge while the checks run.
    return mergedTreeHold({ repo: state.ROOT, base, head: pr.headRefOid }) ?? (main() === base ? null : 'main moved while the merged tree was checked');
  } catch (e) { return `merged tree not checked: ${words(firstLine(e))}`; }
}

/**
 * One pass of the gate over the judged pull requests: at most one merge, and none that the merged tree holds. A merge moves
 * `main`, so what stands behind it waits to be judged again. With `dry` it only says what would happen.
 */
export function* gatePass(prs, { dry, hold = treeHold, send = gh.mergePR }) {
  let merged = false;
  for (const pr of prs) {
    const held = pr.merge && (merged ? 'one merge per tick' : hold(pr));
    const row = held ? { ...pr, merge: false, reasons: [held] } : { ...pr };
    if (row.merge && !dry) {
      try { send(pr); } catch (e) { Object.assign(row, { merge: false, reasons: [`merge failed: ${firstLine(e)}`] }); }
    }
    merged ||= row.merge;
    yield row;
  }
}

/** The verdicts with what the merge last found in the merged tree of the same head (`log`, its own rows on this machine). */
export const withRecorded = (prs, log) => prs.map((p) => {
  const said = p.merge && log.findLast((r) => r.number === p.number && r.head === p.headRefOid)?.reasons.filter((r) => TREE_RED.test(r) || r.startsWith('merged tree not checked'));
  return said?.length ? { ...p, merge: false, reasons: said } : p;
});

export function newestWeek(root = state.ROOT) {
  try {
    const dir = path.join(root, 'work', 'weeks');
    const f = fs.readdirSync(dir).filter((n) => n.endsWith('.md')).sort().pop();
    return f ? path.join(dir, f) : null;
  } catch { return null; }
}

export async function collect({ root = state.ROOT, now = new Date() } = {}) {
  let prs = [], offline = false;
  try { prs = withRecorded(await evaluatedPRs({ root, now }), state.readJsonl('merge')); } catch (e) { offline = true; console.error(`dashboard: ${firstLine(e)}`); }
  const weekFile = newestWeek(root);
  const read = (file, fallback) => quiet(() => fs.readFileSync(path.join(root, file), 'utf8'), fallback);
  // The nightly, device and clean runs publish their newest result per OS as <kind>/<os>.json.
  const newest = (kind) => Object.fromEntries(['windows', 'macos', 'linux'].map((os) => [os, state.readResult(`${kind}/${os}.json`)]));
  const usage = state.readJsonl('usage', { limit: 1 }).pop() || null;
  return {
    now: now.toISOString(),
    offline,
    prs: prs.map(({ number, title, headRefName, merge, reasons, createdAt }) => ({ number, title, headRefName, merge, reasons, createdAt })),
    asks: quiet(() => gh.listAsks(), []),
    merged: quiet(() => gh.mergedSince(new Date(now.getTime() - 30 * 86400e3).toISOString().slice(0, 10)), []),
    queue: weekFile ? { week: path.basename(weekFile, '.md'), rows: tableRows(fs.readFileSync(weekFile, 'utf8'), 'Queue') } : null,
    waitingOnOwner: tableRows(read('work/todo.md', ''), 'Waiting on '),
    ci: quiet(() => gh.mainCi(), null),
    devices: newest('devices'),
    clean: newest('clean'),
    usage,
    budget: state.attribution(state.readJsonl('runs'), usage?.usage?.weekly?.pct, lastReset(now)),
    lastRuns: quiet(() => lastRuns(state.listPublished('nights'), (f) => state.readPublished(`nights/${f}`)), []),
    jobs: JSON.parse(read('scripts/auto/schedule.json', '{"jobs":[]}')).jobs,
  };
}
