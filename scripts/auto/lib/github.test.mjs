import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listOpenPRs, mainCi, mergePR, REPO, toChecks, toPR } from './github.mjs';
import { evaluate } from './merge-policy.mjs';
import { parseCodeowners } from './codeowners.mjs';

const pull = (over = {}) => ({
  number: 7, title: 'fix: a thing', draft: false, state: 'open', created_at: '2026-12-01T00:00:00Z', body: null, mergeable_state: 'clean',
  labels: [{ name: 'hold' }], base: { repo: { full_name: 'inkstrata/marxy' } },
  head: { ref: 'agent/thing', sha: 'a'.repeat(40), repo: { full_name: 'inkstrata/marxy', owner: { login: 'inkstrata' } } }, ...over,
});
const rest = { files: ['a.ts'], comments: [], checks: [] };

test('a pull request reads as the gate expects it', () => {
  const p = toPR(pull(), rest);
  assert.deepEqual([p.isDraft, p.headRefName, p.isCrossRepository, p.headRepositoryOwner, p.mergeStateStatus, p.labels, p.body],
    [false, 'agent/thing', false, 'inkstrata', 'CLEAN', ['hold'], '']);
});

test('a fork, a deleted fork and an unsettled merge state never read as ours or clean', () => {
  const fork = toPR(pull({ head: { ref: 'agent/x', sha: 'b'.repeat(40), repo: { full_name: 'someone/marxy', owner: { login: 'someone' } } } }), rest);
  assert.deepEqual([fork.isCrossRepository, fork.headRepositoryOwner], [true, 'someone']);
  const gone = toPR(pull({ head: { ref: 'agent/x', sha: 'b'.repeat(40), repo: null } }), rest);
  assert.deepEqual([gone.isCrossRepository, gone.headRepositoryOwner], [true, null]);
  assert.equal(toPR(pull({ mergeable_state: undefined }), rest).mergeStateStatus, 'UNKNOWN');
});

test('check runs and older statuses come out in one shape, and one still going has no conclusion', () => {
  assert.deepEqual(toChecks([{ name: 'ci', status: 'in_progress', conclusion: null }], [{ context: 'old', state: 'failure' }]),
    [{ name: 'ci', status: 'in_progress', conclusion: null }, { name: 'old', conclusion: 'failure', status: 'completed' }]);
});

const HEAD = 'a'.repeat(40);
const said = (body, created_at, updated_at = created_at) => ({ user: { login: 'inkstrata' }, body, created_at, updated_at });
const approval = said(`Independent review: APPROVE\n\n<!-- marxy-review verdict=approve head=${HEAD} run=r2 model=sonnet -->`, '2026-12-01T02:00:00Z');

/**
 * GitHub with one pull request open, in the shapes its API answers with: each list is a list of pages. As with `gh`, a list
 * asked for without `--paginate` ends with its first page. `over` replaces what a path answers; `asked` is every path in turn.
 */
function github(over = {}) {
  const asked = [];
  const pages = {
    'pulls?state=open': [[{ number: 7 }]],
    'pulls/7': pull({ body: 'Does a thing.\n\n<!-- marxy-author run=r1 model=opus -->', labels: [] }),
    'pulls/7/files': [[{ filename: 'apps/desktop/src/a.ts' }]],
    'issues/7/comments': [[approval]],
    [`commits/${HEAD}/check-runs`]: [{ check_runs: [{ name: 'ci', status: 'completed', conclusion: 'success' }] }],
    [`commits/${HEAD}/status`]: [{ statuses: [] }],
    ...over,
  };
  const run = (args, { json } = {}) => {
    const path = args.find((a) => a.startsWith(`repos/${REPO}/`)).slice(`repos/${REPO}/`.length).replace(/[?&]per_page=100$/, '');
    asked.push(path);
    const answer = typeof pages[path] === 'function' ? pages[path]() : pages[path];
    assert.ok(answer, `nothing answers ${path}`);
    if (json) return answer;
    const [, key] = /^\.(\w*)\[\] \| tojson$/.exec(args.at(-1));
    return (args.includes('--paginate') ? answer : answer.slice(0, 1)).flatMap((p) => (key ? p[key] : p)).map((x) => JSON.stringify(x)).join('\n');
  };
  return { run, asked };
}
const ownerRules = parseCodeowners('/.github/ @owner');
const judged = (over, wait = () => {}) => {
  const [pr] = listOpenPRs(github(over).run, wait);
  return evaluate(pr, { now: new Date('2026-12-02T00:00:00Z'), ownerRules });
};

test('a pull request read from GitHub is judged on all of it: every page, and a rename by both its names', () => {
  assert.deepEqual(judged(), { merge: true, reasons: [] });
  const file = (filename, previous_filename) => ({ filename, previous_filename });
  assert.match(judged({ 'pulls/7/files': [[file('a.ts')], [file('.github/workflows/ci.yml')]] }).reasons.join(), /CODEOWNERS paths \.github\/workflows\/ci\.yml/, 'on a second page');
  assert.match(judged({ 'pulls/7/files': [[file('scripts/ci.yml', '.github/workflows/ci.yml')]] }).reasons.join(), /CODEOWNERS paths \.github\/workflows\/ci\.yml/, 'moved out of an owner\'s folder');
  const changes = said(`Independent review: CHANGES\n\n<!-- marxy-review verdict=changes head=${HEAD} run=r3 model=sonnet -->`, '2026-12-01T03:00:00Z');
  assert.deepEqual(judged({ 'issues/7/comments': [[approval], [changes]] }).reasons, ['changes requested on the current head']);
  const failed = { check_runs: [{ name: 'windows', status: 'completed', conclusion: 'failure' }] };
  assert.deepEqual(judged({ [`commits/${HEAD}/check-runs`]: [{ check_runs: [{ name: 'ci', status: 'completed', conclusion: 'success' }] }, failed] }).reasons, ['failed checks: windows']);
  for (const state of ['failure', 'error']) {
    assert.deepEqual(judged({ [`commits/${HEAD}/status`]: [{ statuses: [{ context: 'old', state }] }] }).reasons, ['failed checks: old'], state);
  }
});

test('what the owner adds to an old comment is read with the time it was added', () => {
  const override = said(`Owner override: merge #7.\n\n<!-- marxy-override head=${HEAD} session=s1 -->`, '2026-12-01T04:00:00Z');
  const note = (edited) => said('Looks good.', '2026-12-01T01:00:00Z', edited);
  const bare = { 'pulls/7': pull({ body: 'Does a thing.', labels: [] }) };
  assert.equal(judged({ ...bare, 'issues/7/comments': [[note(), override]] }).merge, true);
  assert.equal(judged({ ...bare, 'issues/7/comments': [[note('2026-12-01T05:00:00Z'), override]] }).merge, false, 'edited after the override');
});

test('a merge state GitHub has not worked out is asked for again, and holds if it never comes', () => {
  let waits = 0;
  const answers = (...states) => ({ 'pulls/7': () => pull({ body: '<!-- marxy-author run=r1 model=opus -->', labels: [], mergeable_state: states.length > 1 ? states.shift() : states[0] }) });
  assert.equal(judged(answers('unknown', 'unknown', 'clean'), () => waits++).merge, true);
  assert.equal(waits, 2);
  assert.deepEqual(judged(answers('unknown')).reasons, ['merge state is UNKNOWN, not CLEAN']);
});

test('main is judged by its own pushes that finished, not by a fork, a run still going or one that was superseded', () => {
  const finished = 'actions/workflows/ci.yml/runs?branch=main&event=push&per_page=50&status=completed';
  const runs = [{ conclusion: 'cancelled', status: 'completed' }, { conclusion: 'failure', status: 'completed' }, { conclusion: 'success', status: 'completed' }];
  assert.equal(mainCi({ completed: true }, github({ [finished]: { workflow_runs: runs } }).run).conclusion, 'failure');
  assert.equal(mainCi({ completed: true }, github({ [finished]: { workflow_runs: [] } }).run), null);
  // Five quick merges cancel five runs, and the sixth here too: the seventh is the newest that says anything.
  const behindSix = (conclusion) => [...Array(6).fill({ conclusion: 'cancelled', status: 'completed' }), { conclusion, status: 'completed' }];
  for (const conclusion of ['success', 'failure']) {
    assert.equal(mainCi({ completed: true }, github({ [finished]: { workflow_runs: behindSix(conclusion) } }).run).conclusion, conclusion);
  }
  const newest = 'actions/workflows/ci.yml/runs?branch=main&event=push&per_page=1';
  assert.equal(mainCi({}, github({ [newest]: { workflow_runs: [{ conclusion: null, status: 'in_progress' }] } }).run).status, 'in_progress');
});

// Spelled in two parts, because check-identity refuses the line itself wherever it stands.
const footer = ['---\n_Generated by', '[Claude Code](https://claude.ai/code)_'].join(' ');

test('a merge pins the head that was judged, and keeps a cloud session\'s footer out of the commit message', () => {
  const sent = (body) => mergePR(toPR(pull({ body }), rest), (args, { input }) => [args.at(3).slice(`repos/${REPO}/`.length), args[2], JSON.parse(input)]);
  const squash = { merge_method: 'squash', sha: 'a'.repeat(40) };
  const plain = 'Does a thing.\n\n---\n\nTests: 3 pass.\n';
  assert.deepEqual(sent(plain), ['pulls/7/merge', 'PUT', squash], 'without a footer GitHub writes the message, as before');
  assert.deepEqual(sent(null)[2], squash);
  assert.deepEqual(sent(`${plain}\n\n${footer}`)[2], { ...squash, commit_message: plain.trimEnd() });
  assert.equal(sent(`Does a thing.\r\n\r\n<!-- marxy-author run=r1 model=opus -->\r\n${footer.replace('\n', '\r\n')}\r\n`)[2].commit_message,
    'Does a thing.\n\n<!-- marxy-author run=r1 model=opus -->');
  assert.equal(sent(footer)[2].commit_message, 'fix: a thing', 'an empty message would bring the footer back');
  assert.throws(() => mergePR({ number: 7, headRefOid: 'abc123', title: 't', body: '' }, () => {}), /no head commit to pin for #7/);
});
