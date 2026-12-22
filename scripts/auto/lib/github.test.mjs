import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toChecks, toPR } from './github.mjs';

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
