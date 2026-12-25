import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILE_CHECKS, mergedTreeHold, words } from './merged-tree.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
let home, repo, tmp, base, five, six, clash;
const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const write = (name, text) => { fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true }); fs.writeFileSync(path.join(repo, name), text); };
const commit = (files) => { for (const [n, t] of Object.entries(files)) write(n, t); git('add', '-A'); git('commit', '-qm', 'c'); return git('rev-parse', 'HEAD'); };
const from = (id, files) => { git('checkout', '-q', '--detach', id); return commit(files); };
const objects = () => git('count-objects', '-v');

// A check that allows ten lines in all, so that two branches with five and six more are each green and red together.
const LINES = `import fs from 'node:fs';
const dir = new URL('../apps/', import.meta.url);
const n = fs.readdirSync(dir).reduce((sum, f) => sum + fs.readFileSync(new URL(f, dir), 'utf8').split('\\n').filter(Boolean).length, 0);
if (n > 10) { console.error(\`✗ \${n} lines, over 10\\n    fix: take some out\`); process.exit(1); }
console.log('lines ok');
`;
const lines = (n) => 'x\n'.repeat(n);
const hold = (o) => mergedTreeHold({ repo, tmp, base, checks: ['scripts/check-lines.mjs'], ...o });

before(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'marxy-merged-test-'));
  [repo, tmp] = ['repo with a space', 'tmp'].map((n) => { const p = path.join(home, n); fs.mkdirSync(p); return p; });
  git('init', '-q');
  base = commit({
    'package.json': '{"type":"module"}\n', 'apps/a.txt': lines(1), 'scripts/check-lines.mjs': LINES,
    'scripts/check-types.mjs': "import ts from 'typescript';\nif (!ts.version) process.exit(1);\nconsole.log('types ok');\n",
    'scripts/check-hangs.mjs': 'setInterval(() => {}, 1000);\n',
    'scripts/check-token.mjs': 'if (process.env.GH_TOKEN) { console.error("✗ sees the token"); process.exit(1); }\nconsole.log("token ok");\n',
    'scripts/check-silent.mjs': '',
    'scripts/check.mjs': "// runs check-lines.mjs and check-gone.mjs\n",
  });
  five = from(base, { 'apps/five.txt': lines(5) });
  six = from(base, { 'apps/six.txt': lines(6) });
  clash = from(base, { 'apps/five.txt': 'something else\n' });
});
after(() => fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }));

test('two branches that are green alone and red together are held, with the words of the check', () => {
  assert.equal(hold({ head: five }), null);
  assert.equal(hold({ head: six }), null);
  assert.equal(hold({ base: five, head: six }), 'red once merged with main: check-lines: ✗ 12 lines, over 10 fix: take some out');
});

test('a text conflict is held, and names the file', () => {
  assert.equal(hold({ base: five, head: clash }), 'conflicts with main in apps/five.txt');
});

test('what it cannot tell is held: a commit this clone lacks, no commit id, a check that is not there, no repository', () => {
  assert.match(hold({ head: 'a'.repeat(40) }), /^merged tree not checked: .*a{40}/);
  for (const head of [undefined, '', 'main', '--help']) assert.match(hold({ head }), /not checked: no commit id/);
  assert.match(hold({ head: five, checks: ['scripts/check-gone.mjs'] }), /^red once merged with main: check-gone: .*Cannot find module 'check-gone\.mjs'/);
  assert.match(hold({ head: five, repo: tmp }), /^merged tree not checked: /);
});

test('a check that passes without a word is held: it may never have run', () => {
  assert.equal(hold({ head: five, checks: ['scripts/check-silent.mjs'] }), 'merged tree not checked: check-silent said nothing, so it may not have run');
});

test('a check that the pull request takes out, out of `pnpm check` too, holds nothing', () => {
  assert.equal(hold({ head: five, checks: ['scripts/check-old.mjs', 'scripts/check-lines.mjs'] }), null);
});

// Half of the real checks look whether they were started by name, and compare a real path with the one they were given.
test('a temporary folder behind a link is no way round a check', () => {
  const link = path.join(home, 'link');
  fs.symlinkSync(tmp, link, 'junction');
  const started = `import { fileURLToPath } from 'node:url';\nif (process.argv[1] === fileURLToPath(import.meta.url)) { console.error('✗ ran'); process.exit(1); }\nconsole.log('ok');\n`;
  const head = from(base, { 'scripts/check-started.mjs': started });
  assert.equal(hold({ head, tmp: link, checks: ['scripts/check-started.mjs'] }), 'red once merged with main: check-started: ✗ ran');
});

test('a reason holds no folder of this machine', () => {
  const said = (t) => words(t);
  assert.equal(said("Cannot find module 'typescript/package.json'\nRequire stack:\n- /Users/ada/Dev/marxy/scripts/auto/lib/merged-tree.mjs"),
    "Cannot find module 'typescript/package.json' Require stack: - merged-tree.mjs");
  assert.equal(said("ENOSPC: no space left on device, copyfile 'C:\\Users\\Ada L\\marxy\\typescript.js' -> 'D:\\Temp\\marxy-merged-x\\typescript.js'"),
    "ENOSPC: no space left on device, copyfile 'typescript.js' -> 'typescript.js'");
  assert.equal(said('at file:///home/ada/marxy/a.mjs:3:1 and file:///C:/Users/Ada%20L/b.mjs'), 'at b.mjs');
  const kept = '✗ check-coupling: view/rendered-view.ts 3400 (recorded 3300) fix: see docs/principles.md and https://example.invalid/a/b';
  assert.equal(said(kept), kept);
});

test('a check that hangs is stopped at the time limit, and held', () => {
  const start = Date.now();
  assert.equal(hold({ head: five, checks: ['scripts/check-hangs.mjs'], limitMs: 4000 }), 'merged tree not checked: over the limit of 4 s');
  assert.ok(Date.now() - start < 20_000);
});

test('a check finds typescript, and none of the tokens of the gate', () => {
  const had = process.env.GH_TOKEN;
  process.env.GH_TOKEN = 'not-a-token';
  try { assert.equal(hold({ head: five, checks: ['scripts/check-types.mjs', 'scripts/check-token.mjs'] }), null); } finally {
    if (had === undefined) delete process.env.GH_TOKEN; else process.env.GH_TOKEN = had;
  }
});

test('nothing stays behind, in the temporary folder or in the clone, however it ended', () => {
  const [objectsBefore, status] = [objects(), git('status', '--porcelain')];
  hold({ head: five }); hold({ base: five, head: six }); hold({ base: five, head: clash }); hold({ head: 'a'.repeat(40) });
  assert.deepEqual(fs.readdirSync(tmp), []);
  assert.equal(objects(), objectsBefore);
  assert.equal(git('status', '--porcelain'), status);
});

test('every check the gate runs is one that `pnpm check` runs', () => {
  const all = fs.readFileSync(path.join(root, 'scripts/check.mjs'), 'utf8');
  for (const check of FILE_CHECKS) assert.ok(fs.existsSync(path.join(root, check)) && all.includes(`'${path.basename(check)}'`), check);
});
