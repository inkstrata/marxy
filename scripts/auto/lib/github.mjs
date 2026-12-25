// Thin gh wrapper over GitHub's REST API. Only the inkstrata account contributes to the repo, so on the owner's machines
// every call carries its token; in GitHub Actions and in a cloud session the ambient login is used. REST and not `gh pr`:
// those commands speak GraphQL, which a cloud session's proxy refuses, and the gate has to run where the owner's PC is not.
import { execFileSync } from 'node:child_process';
import { withoutFooter } from './merge-policy.mjs';

export const REPO = 'inkstrata/marxy';
let cached;

// The token is fetched once per process; if that fails the ambient gh login is used.
export function ghToken() {
  if (cached === undefined) {
    try {
      cached = execFileSync('gh', ['auth', 'token', '-u', 'inkstrata'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null;
    } catch { cached = null; }
  }
  return cached;
}

export function gh(args, { json = false, input } = {}) {
  const env = { ...process.env };
  const token = ghToken();
  if (token) env.GH_TOKEN = token;
  const out = execFileSync('gh', args, { env, input, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['pipe', 'pipe', 'pipe'] });
  return json ? JSON.parse(out || 'null') : out;
}

// What the gate reads and sends goes through `run`, which is `gh` everywhere but in the tests: they stand in for GitHub.

/** One REST call on the repository, `api('pulls/7')`; a `body` is sent as JSON. */
const api = (path, method = 'GET', body, run = gh) => run(['api', '-X', method, `repos/${REPO}/${path}`, ...(body ? ['--input', '-'] : [])],
  { json: true, input: body && JSON.stringify(body) });

/** Every item of a list, whatever its page count; `pick` is the jq that reaches the items of a page. */
const all = (path, pick = '.[]', run = gh) => run(['api', '--paginate', `repos/${REPO}/${path}${path.includes('?') ? '&' : '?'}per_page=100`, '--jq', `${pick} | tojson`])
  .split('\n').filter(Boolean).map((l) => JSON.parse(l));

// Every changed path, a rename's old path included: a list that dropped where a file came from could hide an owner path
// from the gate.
export const prFiles = (n, run) => all(`pulls/${n}/files`, '.[]', run).flatMap((f) => [f.filename, f.previous_filename].filter(Boolean));

// Every comment with its author and when it last changed: an owner can add a veto to an old comment by editing it.
export const prComments = (n, run) => all(`issues/${n}/comments`, '.[]', run)
  .map((c) => ({ author: c.user?.login ?? null, body: c.body, createdAt: c.created_at, updatedAt: c.updated_at }));

/** A commit's check runs, and the statuses older integrations post, in one shape. A check still going has no conclusion. */
export const toChecks = (runs, statuses) => [...runs.map(({ name, conclusion, status }) => ({ name, conclusion, status })),
  ...statuses.map((s) => ({ name: s.context, conclusion: s.state, status: 'completed' }))];

// GitHub works out whether a pull request merges cleanly after it is asked, so the first answer can be `unknown`.
const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
function settled(n, run, wait, tries = 3) {
  const pr = api(`pulls/${n}`, 'GET', undefined, run);
  return pr.mergeable_state !== 'unknown' || !tries ? pr : (wait(), settled(n, run, wait, tries - 1));
}

/** A pull request as the gate reads it. Where the head lives matters: the gate trusts only the contributor's own branches. */
export function toPR(p, { files, comments, checks }) {
  return {
    number: p.number, createdAt: p.created_at, title: p.title, isDraft: p.draft, state: p.state, headRefName: p.head.ref, headRefOid: p.head.sha,
    isCrossRepository: p.head.repo?.full_name !== p.base.repo.full_name, headRepositoryOwner: p.head.repo?.owner?.login ?? null,
    labels: (p.labels || []).map((l) => l.name), body: p.body || '', files, comments, checks, mergeStateStatus: String(p.mergeable_state ?? 'unknown').toUpperCase(),
  };
}

export const listOpenPRs = (run, wait = pause) => all('pulls?state=open', '.[]', run).map(({ number }) => {
  const p = settled(number, run, wait);
  const checks = toChecks(all(`commits/${p.head.sha}/check-runs`, '.check_runs[]', run), all(`commits/${p.head.sha}/status`, '.statuses[]', run));
  return toPR(p, { files: prFiles(number, run), comments: prComments(number, run), checks });
});

/**
 * The merge names the commit the gate judged: a push after the judgement makes GitHub refuse it. The repository's own
 * settings write the squash commit from the pull request's title and description, and delete the branch. What a cloud
 * session adds below every description it writes, and cannot take out, is the one thing kept out of `main`. An empty
 * message would bring the description back, so one with nothing else in it gives way to the title.
 */
export function mergePR({ number, headRefOid, title, body }, run) {
  if (!/^[0-9a-f]{40}$/i.test(String(headRefOid))) throw new Error(`no head commit to pin for #${number}`);
  return api(`pulls/${number}/merge`, 'PUT', { merge_method: 'squash', sha: headRefOid, ...(withoutFooter(body) !== body && { commit_message: withoutFooter(body) || title }) }, run);
}

/** Pull requests merged on or after an ISO date, newest first. */
export function mergedSince(isoDate, page = 1) {
  const rows = api(`pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`) || [];
  const more = rows.length === 100 && page < 10 && rows.at(-1).updated_at.slice(0, 10) >= isoDate;
  return [...rows.filter((p) => p.merged_at?.slice(0, 10) >= isoDate).map((p) => ({ number: p.number, title: p.title, mergedAt: p.merged_at, headRefName: p.head.ref })),
    ...(more ? mergedSince(isoDate, page + 1) : [])];
}

// The newest run, whatever its state (the dashboard shows it), or with `completed` the newest that finished and was not
// cancelled: a run another push superseded says nothing about whether main is red. Fifty are asked for, since a row of quick
// merges cancels several in a row and the finished one behind them is still the word on main. Pushes only: a pull request from a
// fork whose branch is called main is listed under that name too, and a stranger's run must not speak for this one.
export function mainCi({ completed = false } = {}, run) {
  const { workflow_runs: runs = [] } = api(`actions/workflows/ci.yml/runs?branch=main&event=push&per_page=${completed ? 50 : 1}${completed ? '&status=completed' : ''}`, 'GET', undefined, run) || {};
  const r = completed ? runs.find((x) => !['cancelled', 'skipped'].includes(String(x.conclusion).toLowerCase())) : runs[0];
  return r ? { conclusion: r.conclusion, status: r.status, url: r.html_url, createdAt: r.created_at } : null;
}

// Issues only: GitHub lists a pull request as an issue too.
const issues = (label) => all(`issues?state=open&labels=${label}`).filter((i) => !i.pull_request);

// Ad hoc work the owner asked for: open issues labelled `ask`, oldest first. As on pull requests, only the contributor's
// own count, so nobody else can queue work for the automation; a `hold` label parks one.
export function listAsks() {
  return issues('ask').filter((i) => i.user?.login === 'inkstrata')
    .map((i) => ({ number: i.number, title: i.title, held: i.labels.some((l) => l.name === 'hold') })).sort((a, b) => a.number - b.number);
}

const TITLE = 'Marxy dashboard';

export function upsertDashboardIssue(body) {
  const hit = issues('dashboard').find((i) => i.title === TITLE);
  if (hit) return api(`issues/${hit.number}`, 'PATCH', { body }).number;
  const { number } = api('issues', 'POST', { title: TITLE, labels: ['dashboard'], body });
  try { gh(['issue', 'pin', String(number), '-R', REPO]); } catch { /* pin limit or permissions: the issue still exists */ }
  return number;
}
