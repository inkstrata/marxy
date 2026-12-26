// What the index lists of a repository against what git itself leaves out: small trees on disk, asked of `git check-ignore`.
// And what is not git's answer: a place inside a repository, where the rules above it are out of reach, and a folder of repositories.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { planEvents } from '@marxy/core/src/index-model/index.ts';
import { IGNORE_READ_BYTES, walkRoot, type IndexLoadShell } from './walk.ts';

const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'marxy-git-ignore-'))).replace(/\\/g, '/');
after(() => rmSync(base, { recursive: true, force: true }));

/** The disk as the shell shows it for the places `open`: a listing leaves `.git` out, and a read outside them is refused. `read` is every file asked for. */
function shellOf(...open: readonly string[]): { readonly shell: IndexLoadShell; readonly read: string[]; calls(): number } {
  const read: string[] = [];
  let calls = 0;
  const reach = (path: string): void => {
    calls++;
    if (!open.some((place) => path === place || path.startsWith(`${place}/`))) throw Object.assign(new Error(path), { code: 'outside' });
  };
  const shell: IndexLoadShell = {
    async readDir(dir) {
      reach(dir);
      return readdirSync(dir, { withFileTypes: true }).filter((e) => e.name !== '.git').map((e) => {
        const path = `${dir}/${e.name}`;
        const { size, mtimeMs } = statSync(path);
        return { path, size, mtimeMs, isDir: e.isDirectory() };
      });
    },
    readFile: (path) => shell.readHead(path, Number.POSITIVE_INFINITY),
    async readHead(path, most) {
      read.push(path);
      reach(path);
      return new Uint8Array(readFileSync(path)).subarray(0, most);
    },
  };
  return { shell, read, calls: () => calls };
}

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
const listed = async (place: string, { shell } = shellOf(place)): Promise<string[]> => (await walkRoot(shell, place)).entries.map((e) => e.path).sort();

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

const kept = async (top: string): Promise<void> => {
  const want = keptByGit(top, top);
  assert.ok(want.length > 0 && want.length < filesUnder(top).length, `${top} holds some of each`);
  assert.deepEqual(await listed(top), want, top);
};

test('what git leaves out of a repository is not listed, and all else is', async () => {
  const top = `${base}/one`;
  repository(top, TREE);
  await kept(top);
});

test('a rule that names what is in a folder, or everything and then not, holds as git has it, from either file', async () => {
  const files = { 'a.md': 'x', 'a.txt': 'x', 'site/index.md': 'x', 'site/keep.md': 'x', 'site/in/b.md': 'x', 'site/in/b.txt': 'x', 'lib/c.txt': 'x' };
  let n = 0;
  for (const rules of ['site/*\n', 'site/**\n', 'site/\n', 'site/*\n!site/keep.md\n', '*\n!*/\n!*.md\n', '/*\n!/site/\n', '*\n!site\n!site/keep.md\n']) {
    for (const file of ['.gitignore', '.git/info/exclude']) {
      const top = `${base}/shape-${n++}`;
      repository(top, { ...files, [file]: rules });
      await kept(top);
    }
  }
});

test('a place inside a repository lists its files whatever the rules above it say, by its own, and nothing above it is read', async () => {
  let n = 0;
  for (const rules of ['site/\n', 'site/*\n', 'site/**\n', '*\n', '/*\n', '*.md\n']) {
    const top = `${base}/around-${n++}`;
    repository(top, { '.gitignore': rules, '.git/info/exclude': rules, 'site/.gitignore': '*.log\n', 'site/a.md': 'x', 'site/in/b.md': 'x', 'site/in/b.log': 'x' });
    const disk = shellOf(`${top}/site`);
    assert.deepEqual(await listed(`${top}/site`, disk), [`${top}/site/a.md`, `${top}/site/in/b.md`], rules);
    assert.deepEqual(disk.read.filter((path) => !path.startsWith(`${top}/site/`)), []);
  }
});

test('one look for a `.git`, at the place itself, however many folders are in it; each call is counted', async () => {
  const projects = `${base}/projects`;
  repository(`${projects}/a`, { '.git/info/exclude': 'mine.md\n', '.gitignore': '*.log\n', 'mine.md': 'x', 'a.log': 'x' });
  for (let i = 0; i < 40; i++) {
    mkdirSync(`${projects}/p${i}/docs`, { recursive: true });
    writeFileSync(`${projects}/p${i}/docs/x.txt`, 'x');
  }
  const disk = shellOf(projects);
  const walk = await walkRoot(disk.shell, projects);
  assert.deepEqual(disk.read.filter((path) => path.includes('/.git/') || path.endsWith('/.git')), [`${projects}/.git/info/exclude`, `${projects}/.git`]);
  assert.equal(walk.calls, disk.calls());
  assert.ok(walk.entries.some((e) => e.path === `${projects}/a/mine.md`), 'the `info/exclude` of a repository further down is not read');
  assert.ok(!walk.entries.some((e) => e.path === `${projects}/a/a.log`), 'its `.gitignore` is');
});

test('a worktree has its repository’s info/exclude where a place of the reader’s reaches it, and is listed without it elsewhere', async () => {
  const main = `${base}/main`;
  const tree = `${base}/tree`;
  repository(main, { '.git/info/exclude': 'mine.md\n', 'a.md': 'x' });
  git(main, ['add', 'a.md']);
  git(main, ['-c', 'user.name=ada', '-c', 'user.email=ada@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'one']);
  git(main, ['worktree', 'add', '-q', tree]);
  writeFileSync(`${tree}/mine.md`, 'x');
  assert.deepEqual(keptByGit(tree, tree).filter((p) => p.endsWith('.md')), [`${tree}/a.md`]);
  assert.deepEqual((await listed(tree, shellOf(tree, main))).filter((p) => p.endsWith('.md')), [`${tree}/a.md`]);
  assert.deepEqual((await listed(tree)).filter((p) => p.endsWith('.md')), [`${tree}/a.md`, `${tree}/mine.md`]);
});

test('an ignore file is read to its cap: the rules before it hold, and the line it cuts is no rule', async () => {
  const top = `${base}/long`;
  const start = '*.log\n';
  // The cap falls after `*.md` of the last line, which would leave out every page.
  const text = `${start}${'#'.repeat(IGNORE_READ_BYTES - start.length - 5)}\n*.mdx\n`;
  assert.equal(text.slice(0, IGNORE_READ_BYTES).slice(-5), '\n*.md');
  for (const file of ['.gitignore', '.git/info/exclude']) {
    repository(top, { '.git/info/exclude': '', '.gitignore': '', [file]: text, 'a.md': 'x', 'a.log': 'x', 'a.mdx': 'x' });
    const { shell } = shellOf(top);
    const asked: number[] = [];
    const seen: IndexLoadShell = { ...shell, readHead: (path, most) => { if (path.endsWith(file)) asked.push(most); return shell.readHead(path, most); } };
    const found = (await walkRoot(seen, top)).entries.map((e) => e.path).sort();
    assert.deepEqual([found, asked], [[`${top}/a.md`, `${top}/a.mdx`], [IGNORE_READ_BYTES]], file);
  }
});

test('a file that changes is judged by the same rules as the walk', async () => {
  const top = `${base}/one`;
  const { ignoreRules } = await walkRoot(shellOf(top).shell, top);
  const all = filesUnder(top).filter((path) => !IGNORE.test(path));
  const plan = planEvents(new Set(), all.map((path) => ({ kind: 'modified', path })), top, ignoreRules);
  assert.deepEqual(plan.reread.sort(), keptByGit(top, top));
});
