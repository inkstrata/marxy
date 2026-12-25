// What the index lists against what git itself leaves out: a small tree on disk, asked of `git check-ignore`, from the
// repository's top, from places inside it, and from a folder of repositories around it.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { planEvents } from '@marxy/core/src/index-model/index.ts';
import { walkRoot, type IndexLoadShell } from './walk.ts';

const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'marxy-git-ignore-'))).replace(/\\/g, '/');
after(() => rmSync(base, { recursive: true, force: true }));

/** The disk as the shell lists it: no `.git`, whose files are read by name. `read` is every file asked for. */
const read: string[] = [];
const shell: IndexLoadShell = {
  readDir: async (dir) => readdirSync(dir, { withFileTypes: true }).filter((e) => e.name !== '.git' || !e.isDirectory()).map((e) => {
    const path = `${dir}/${e.name}`;
    const { size, mtimeMs } = statSync(path);
    return { path, size, mtimeMs, isDir: e.isDirectory() };
  }),
  async readFile(path) {
    read.push(path);
    return new Uint8Array(readFileSync(path));
  },
  readHead: async (path, most) => new Uint8Array(readFileSync(path)).subarray(0, most),
};

const git = (cwd: string, args: readonly string[], input = ''): string => {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: join(base, 'no-config'), GIT_CONFIG_NOSYSTEM: '1', GIT_CEILING_DIRECTORIES: base };
  try {
    return execFileSync('git', ['-c', 'core.excludesFile=', '-c', 'core.quotePath=false', ...args], { cwd, input, env, encoding: 'utf8' });
  } catch (e) {
    // `check-ignore` ends with 1 when it names nothing.
    if ((e as { status?: number }).status === 1) return '';
    throw e;
  }
};

/** Makes the files of `tree` under `top`, a repository of its own. */
function repository(top: string, tree: Readonly<Record<string, string>>): void {
  mkdirSync(top, { recursive: true });
  git(top, ['init', '-q']);
  for (const [path, text] of Object.entries(tree)) {
    mkdirSync(dirname(join(top, path)), { recursive: true });
    writeFileSync(join(top, path), text);
  }
}

const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === '.git' ? [] : e.isDirectory() ? filesUnder(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));

const IGNORE = /\/\.(?:git)?ignore$/;
/** Every file under `place` that git does not leave out, as git says it. */
function keptByGit(top: string, place: string): string[] {
  const all = filesUnder(place).filter((path) => !IGNORE.test(path));
  const out = new Set(git(top, ['check-ignore', '-z', '--stdin'], all.map((p) => `${p}\0`).join('')).split('\0'));
  return all.filter((path) => !out.has(path)).sort();
}
const listed = async (place: string): Promise<string[]> => (await walkRoot(shell, place)).entries.map((e) => e.path).sort();

const TREE: Readonly<Record<string, string>> = {
  '.git/info/exclude': '# mine alone\nprivate/\n/notes.md\n*.local\n!shared.local\ndocs/plans/draft-*.md\n',
  '.gitignore': '*.log\n!keep.log\n/tmp/*\n!/tmp/kept.md\ngen/\nsub/deep/*.txt\n**/cache/**\n!wanted.local\n\\#hash.md\nspaced\\ \n[ab]?.dat\n',
  'docs/.gitignore': '!notice.log\n/only-here.md\n*.md.bak\nplans/*.tmp\n!plans/kept.tmp\n',
  'docs/plans/.gitignore': 'x-*\n!x-kept.md\n',
  ...Object.fromEntries([
    'a.md', 'notes.md', 'x.log', 'keep.log', 'tmp/x.md', 'tmp/kept.md', 'tmp/in/x.md', 'gen/a.md', 'private/a.md', 'a.local', 'shared.local', 'wanted.local', '#hash.md', 'a1.dat', 'c1.dat', 'sub/deep/a.txt', 'sub/deep/b.md', 'sub/cache/a.md',
    'docs/notes.md', 'docs/notice.log', 'docs/other.log', 'docs/only-here.md', 'docs/a.md.bak', 'docs/private/k.md', 'docs/gen/k.md', 'docs/a.local', 'docs/cache/x/y.md',
    'docs/plans/plan.md', 'docs/plans/draft-1.md', 'docs/plans/a.tmp', 'docs/plans/kept.tmp', 'docs/plans/x-1.md', 'docs/plans/x-kept.md', 'docs/plans/only-here.md', 'docs/plans/tmp/x.md', 'docs/plans/deep/draft-2.md', 'docs/plans/deep/x.log', 'docs/plans/deep/private/x.md',
  ].map((path) => [path, `${path}\n`])),
};

test('what git leaves out is not listed, and all else is: from the repository’s top and from places inside it', async () => {
  const top = `${base}/one`;
  repository(top, TREE);
  for (const place of [top, `${top}/docs`, `${top}/docs/plans`, `${top}/docs/plans/deep`, `${top}/sub`]) {
    const kept = keptByGit(top, place);
    assert.ok(kept.length > 0 && kept.length < filesUnder(place).length, `${place} holds some of each`);
    assert.deepEqual(await listed(place), kept, place);
  }
  assert.ok(!(await listed(`${top}/docs`)).includes(`${top}/docs/private/k.md`), 'what `.git/info/exclude` names');
});

test('a place that is itself left out is one the reader chose: what is in it is listed', async () => {
  const top = `${base}/chosen`;
  repository(top, { '.gitignore': 'gen/\n*.log\n', 'gen/a.md': 'x', 'gen/a.log': 'x' });
  assert.deepEqual(await listed(`${top}/gen`), [`${top}/gen/a.md`]);
});

test('in a folder of repositories each keeps its own rules, and a folder above that is in none has none', async () => {
  const projects = `${base}/projects`;
  repository(`${projects}/a`, { '.git/info/exclude': 'mine.md\n', 'mine.md': 'x', 'a.md': 'x' });
  repository(`${projects}/b`, { '.gitignore': '*.log\n', 'mine.md': 'x', 'b.log': 'x' });
  writeFileSync(`${base}/.gitignore`, '*.md\n');
  assert.deepEqual(await listed(projects), [`${projects}/a/a.md`, `${projects}/b/mine.md`]);
  assert.ok(!read.includes(`${base}/.gitignore`), 'nor is it read');
});

test('a worktree has its repository’s info/exclude when that can be read', async () => {
  const main = `${base}/main`;
  repository(main, { '.git/info/exclude': 'mine.md\n', 'a.md': 'x' });
  git(main, ['add', 'a.md']);
  git(main, ['-c', 'user.name=ada', '-c', 'user.email=ada@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'one']);
  git(main, ['worktree', 'add', '-q', `${base}/tree`]);
  writeFileSync(`${base}/tree/mine.md`, 'x');
  assert.deepEqual((await listed(`${base}/tree`)).filter((p) => p.endsWith('.md')), keptByGit(`${base}/tree`, `${base}/tree`));
});

test('a file that changes is judged by the same rules as the walk', async () => {
  const top = `${base}/one`;
  const { ignoreRules } = await walkRoot(shell, `${top}/docs`);
  const all = filesUnder(`${top}/docs`).filter((path) => !IGNORE.test(path));
  const plan = planEvents(new Set(), all.map((path) => ({ kind: 'modified', path })), `${top}/docs`, ignoreRules);
  assert.deepEqual(plan.reread.sort(), keptByGit(top, `${top}/docs`));
});
