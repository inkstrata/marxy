// How long the Git kit's commands take on a real repository, started the way Marxy would start them (a process
// with an empty environment, no shell), and whether git through the shadow says what git itself says there.
//
//   node time-git.mjs [folder]            status and reads, on the folder's repository; writes nothing in it
//   node time-git.mjs [folder] --commit   also clones it into the temp folder and times a commit of three files there
//
// The folder defaults to the current one. "git" is this machine's git with this user's settings, as a terminal
// would run it; "shadow" is a git folder made in the temp folder that borrows the repository's index and objects.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, appendFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const withCommit = args.includes('--commit');
const folder = path.resolve(args.find((a) => !a.startsWith('--')) ?? '.');
const win = process.platform === 'win32';
const scratch = mkdtempSync(path.join(tmpdir(), 'git-kit-time-'));
const fwd = (p) => p.replace(/\\/g, '/');

function git(cwd, argv, env, input) {
  const t0 = process.hrtime.bigint();
  const r = spawnSync('git', argv, { cwd, env, input, maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  return { ms, code: r.status, out: r.stdout ?? Buffer.alloc(0), err: String(r.stderr ?? '') };
}
const text = (r) => r.out.toString('utf8').trim();
// The empty environment: what git needs to start, and nothing this user or this machine set for it.
function emptyEnv(extra = {}) {
  const e = { PATH: process.env.PATH ?? process.env.Path ?? '', HOME: path.join(scratch, 'home'), XDG_CONFIG_HOME: path.join(scratch, 'home'),
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: win ? 'NUL' : '/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_ATTR_NOSYSTEM: '1',
    GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: 'none', TMP: path.join(scratch, 'tmp'), TEMP: path.join(scratch, 'tmp'), TMPDIR: path.join(scratch, 'tmp') };
  if (win && process.env.SYSTEMROOT) e.SYSTEMROOT = process.env.SYSTEMROOT;
  return { ...e, ...extra };
}
mkdirSync(path.join(scratch, 'home')); mkdirSync(path.join(scratch, 'tmp'));

// What the repository is, asked of git itself (reads only).
function facts(dir) {
  const r = git(dir, ['rev-parse', '--path-format=absolute', '--show-toplevel', '--absolute-git-dir', '--git-common-dir', '--show-object-format'], process.env);
  if (r.code !== 0) throw new Error(`not a repository: ${r.err.trim()}`);
  const [top, gitDir, common, format] = text(r).split(/\r?\n/);
  const head = text(git(dir, ['rev-parse', '--verify', '-q', 'HEAD'], process.env));
  return { top, gitDir, common, format, head };
}
// The named settings, read as data from the repository's effective settings, and nothing else of them.
const KEYS = ['autocrlf', 'eol', 'safecrlf', 'ignorecase', 'filemode', 'symlinks', 'precomposeunicode', 'longpaths'];
function shadowFor(f, name) {
  const dir = path.join(scratch, name);
  mkdirSync(path.join(dir, 'refs'), { recursive: true }); mkdirSync(path.join(dir, 'info'), { recursive: true });
  writeFileSync(path.join(dir, 'HEAD'), f.head ? `${f.head}\n` : 'ref: refs/heads/unborn\n');
  let cfg = `[core]\n\trepositoryformatversion = ${f.format === 'sha1' ? 0 : 1}\n\tbare = false\n`;
  const copied = [];
  for (const k of KEYS) {
    const v = text(git(f.top, ['config', '--get', `core.${k}`], process.env));
    if (v) { cfg += `\t${k} = ${v}\n`; copied.push(`${k}=${v}`); }
  }
  if (win) cfg += '\tfscache = true\n';
  if (f.format !== 'sha1') cfg += `[extensions]\n\tobjectformat = ${f.format}\n`;
  writeFileSync(path.join(dir, 'config'), cfg);
  for (const n of ['exclude', 'attributes']) {
    const from = path.join(f.common, 'info', n);
    if (existsSync(from)) copyFileSync(from, path.join(dir, 'info', n));
  }
  const env = emptyEnv({ GIT_DIR: dir, GIT_WORK_TREE: f.top, GIT_INDEX_FILE: path.join(f.gitDir, 'index'), GIT_OBJECT_DIRECTORY: path.join(f.common, 'objects') });
  return { dir, env, copied };
}
function median(xs) { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }
function timed(label, n, run) {
  const ms = []; let last;
  for (let i = 0; i < n; i++) { last = run(); ms.push(last.ms); if (last.code !== 0) break; }
  const note = last.code === 0 ? '' : `   FAILED rc=${last.code}: ${last.err.trim().split(/\r?\n/)[0]}`;
  console.log(`  ${label.padEnd(58)} median ${median(ms).toFixed(0).padStart(5)} ms   least ${Math.min(...ms).toFixed(0).padStart(5)} ms   (${ms.length} runs)${note}`);
  return last;
}

try {
  const f = facts(folder);
  const tracked = text(git(f.top, ['ls-files'], process.env)).split('\n').length;
  console.log(`${text(git(f.top, ['--version'], process.env))} on ${process.platform}; node ${process.version}`);
  console.log(`repository: ${tracked} tracked files; a linked worktree: ${fwd(f.gitDir) !== fwd(f.common) ? 'yes' : 'no'}; object format ${f.format}`);
  const sh = shadowFor(f, 'shadow');
  console.log(`settings copied into the shadow as data: ${sh.copied.join(', ') || '(none set)'}`);
  const STATUS = ['--no-optional-locks', 'status', '--porcelain=v2', '-z', '--untracked-files=all', '--ignore-submodules=dirty'];

  console.log('\nreading (nothing is written: --no-optional-locks):');
  timed('a process that does nothing (git --version)', 9, () => git(f.top, ['--version'], emptyEnv()));
  const real = timed('git: status', 9, () => git(f.top, STATUS, process.env));
  const shadow = timed('shadow: status', 9, () => git(f.top, STATUS, sh.env));
  const same = real.out.equals(shadow.out);
  const lines = (b) => b.toString('utf8').split('\0').filter(Boolean);
  console.log(`  status through the shadow says what git says: ${same ? 'yes' : 'NO'} (${lines(real.out).length} entries)`);
  if (!same) {
    const a = new Set(lines(real.out)), b = new Set(lines(shadow.out));
    for (const l of a) if (!b.has(l)) console.log(`    only git:    ${l.slice(0, 140)}`);
    for (const l of b) if (!a.has(l)) console.log(`    only shadow: ${l.slice(0, 140)}`);
  }
  timed('git: where am I (rev-parse, four facts and HEAD)', 9, () => git(f.top, ['rev-parse', '--show-toplevel', '--absolute-git-dir', '--git-common-dir', '--show-object-format', 'HEAD'], process.env));
  const some = text(git(f.top, ['ls-files', '--', '*.md'], process.env)).split('\n')[0];
  if (some && f.head) {
    timed(`shadow: one file as committed (cat-file --filters)`, 9, () => git(f.top, ['cat-file', '--filters', `${f.head}:${some}`], sh.env));
    timed('shadow: which rows a filter keeps (check-attr, 200 paths)', 9, () => {
      const paths = text(git(f.top, ['ls-files', '-z'], process.env)).split('\0').slice(0, 200).join('\0');
      return git(f.top, ['check-attr', '-z', '--stdin', 'filter'], sh.env, paths);
    });
    timed('shadow: 40 commits of the branch (log, plain placeholders)', 9, () => git(f.top, ['log', '-40', '--no-show-signature', '--format=%H%x09%at%x09%an%x09%s', f.head], sh.env));
  }

  if (withCommit) {
    console.log('\na commit of three files, on a clone in the temp folder (the six steps of the kit):');
    const clone = path.join(scratch, 'clone');
    const c0 = git(scratch, ['clone', '-q', '--no-hardlinks', '--depth', '1', `file://${win ? '/' : ''}${fwd(f.top)}`, clone], { ...process.env, GIT_ALLOW_PROTOCOL: 'file' });
    if (c0.code !== 0) throw new Error(`clone failed: ${c0.err.trim().split(/\r?\n/)[0]}`);
    console.log(`  (the clone took ${c0.ms.toFixed(0)} ms)`);
    const cf = facts(clone);
    const md = text(git(clone, ['ls-files', '--', '*.md'], process.env)).split('\n').slice(0, 2);
    for (const p of md) appendFileSync(path.join(clone, p), '\nA line added by the timing probe.\n');
    writeFileSync(path.join(clone, 'probe-new-file.md'), '# New\n');
    const paths = [...md, 'probe-new-file.md'];
    const csh = shadowFor(cf, 'clone-shadow');
    const tmpIndex = path.join(csh.dir, 'index.commit');
    const who = { GIT_AUTHOR_NAME: 'Probe', GIT_AUTHOR_EMAIL: 'probe@example.com', GIT_COMMITTER_NAME: 'Probe', GIT_COMMITTER_EMAIL: 'probe@example.com' };
    const steps = []; let total = 0;
    const step = (label, r) => { steps.push(`${label} ${r.ms.toFixed(0)}`); total += r.ms; if (r.code !== 0) throw new Error(`${label}: ${r.err.trim()}`); return r; };
    step('status', git(clone, STATUS, csh.env));
    step('read-tree', git(clone, ['read-tree', cf.head], { ...csh.env, GIT_INDEX_FILE: tmpIndex }));
    step('update-index (its own index)', git(clone, ['update-index', '--add', '--remove', '-z', '--stdin'], { ...csh.env, GIT_INDEX_FILE: tmpIndex }, paths.join('\0')));
    const tree = text(step('write-tree', git(clone, ['write-tree'], { ...csh.env, GIT_INDEX_FILE: tmpIndex })));
    const commit = text(step('commit-tree', git(clone, ['commit-tree', tree, '-p', cf.head, '-F', '-'], { ...csh.env, ...who }, 'probe: three files\n')));
    step("update-index (the repository's index)", git(clone, ['update-index', '--add', '--remove', '-z', '--stdin'], csh.env, paths.join('\0')));
    step('update-ref', git(clone, ['-c', `core.hooksPath=${path.join(scratch, 'home')}`, 'update-ref', '-m', 'commit: probe: three files', 'HEAD', commit, cf.head], emptyEnv()));
    console.log(`  ${steps.join(' ms, ')} ms`);
    console.log(`  the commit alone (six steps after status): ${(total - Number(steps[0].split(' ').pop())).toFixed(0)} ms`);
    const after = text(git(clone, ['status', '--porcelain=v1'], process.env));
    console.log(`  git's own view afterwards: ${text(git(clone, ['log', '-1', '--format=%h "%s", %an'], process.env))}; left over: ${after || 'nothing'}`);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
