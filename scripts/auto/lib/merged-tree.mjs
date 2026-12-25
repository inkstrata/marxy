// The tree a merge would make, checked before it is made. Two pull requests that are green alone can be red together:
// each one's `ci` ran over the `main` of its day. Nothing here touches a branch, a worktree or the network, and every
// doubt is a reason to hold: a missing commit, a check that cannot run, a time limit reached.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
/** The checks of `pnpm check` that read files alone, and need no package but `typescript`. */
export const FILE_CHECKS = ['boundaries', 'one-parse', 'text-owner', 'tokens', 'csp', 'commonplace', 'listeners', 'coupling', 'shell-can',
  'scale', 'whole-store', 'path-holders'].map((name) => `scripts/check-${name}.mjs`);
/** What those checks read. */
const READ = ['package.json', 'scripts', 'apps', 'packages', 'docs'];
const LIMIT_MS = 120_000;
// The checks are the pull request's own code, so they get what Node needs to start and none of the gate's tokens.
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(path|systemroot|windir|temp|tmp|tmpdir|home|userprofile)$/i.test(k)));
const words = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 900);

/**
 * Why merging `head` into `base` has to wait, in one line, or null when the merged tree passes every check. Both are full
 * commit ids that this clone already has. It never throws.
 */
export function mergedTreeHold({ base, head, repo = REPO_ROOT, checks = FILE_CHECKS, read = READ, limitMs = LIMIT_MS, tmp = os.tmpdir() }) {
  const until = Date.now() + limitMs;
  let dir;
  const run = (cmd, args, opts) => {
    const timeout = until - Date.now();
    if (timeout <= 0) throw Object.assign(new Error('out of time'), { code: 'ETIMEDOUT' });
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 << 20, windowsHide: true, killSignal: 'SIGKILL', ...opts, timeout });
  };
  try {
    dir = fs.mkdtempSync(path.join(tmp, 'marxy-merged-'));
    const tree = path.join(dir, 'tree');
    fs.mkdirSync(path.join(dir, 'objects'));
    fs.mkdirSync(tree);
    const objects = path.resolve(repo, run('git', ['rev-parse', '--git-path', 'objects'], { cwd: repo }).trim());
    // The merge's new objects and its index live in the temporary folder too, so the clone is left as it was.
    const env = { ...process.env, GIT_OBJECT_DIRECTORY: path.join(dir, 'objects'), GIT_ALTERNATE_OBJECT_DIRECTORIES: objects, GIT_INDEX_FILE: path.join(dir, 'index') };
    const git = (args, input) => run('git', ['-c', 'core.longpaths=true', ...args], { cwd: repo, env, input });
    for (const id of [base, head]) {
      if (!/^[0-9a-f]{40}$/i.test(String(id))) return `merged tree not checked: no commit id (${words(id)})`;
      try { git(['cat-file', '-e', `${id}^{commit}`]); } catch (e) {
        if (e.code === 'ETIMEDOUT') throw e;
        return `merged tree not checked: this clone has no commit ${id.slice(0, 8)}; run \`git fetch origin\` and try again`;
      }
    }
    let merged;
    try { merged = git(['merge-tree', '--write-tree', '--name-only', '--no-messages', base, head]); } catch (e) {
      const [id, ...files] = String(e.stdout ?? '').split('\n').filter(Boolean);
      if (e.status === 1 && /^[0-9a-f]{40}$/.test(id)) return `conflicts with main in ${words(files.join(', '))}`;
      throw e;
    }
    git(['read-tree', merged.trim()]);
    const files = git(['ls-files', '-z', '--', ...read]);
    git(['checkout-index', '-z', '--stdin', `--prefix=${tree.split(path.sep).join('/')}/`], files);
    // A copy and not a link: deleting a folder that holds a link into the clone's packages is not a risk worth taking.
    const from = path.dirname(createRequire(import.meta.url).resolve('typescript/package.json'));
    for (const f of ['package.json', 'lib/typescript.js']) fs.cpSync(path.join(from, f), path.join(tree, 'node_modules/typescript', f));
    for (const check of checks) {
      try { run(process.execPath, [path.join(tree, check)], { cwd: tree, env: ENV }); } catch (e) {
        if (e.code === 'ETIMEDOUT') throw e;
        return `red once merged with main: ${path.basename(check, '.mjs')}: ${words(`${e.stdout ?? ''}${e.stderr ?? ''}`) || words(e.message)}`;
      }
    }
    return null;
  } catch (e) {
    return `merged tree not checked: ${e.code === 'ETIMEDOUT' ? `over the limit of ${limitMs / 1000} s` : words(e.stderr || e.message)}`;
  } finally {
    // A file still held on Windows is left to the system's own cleaning of its temporary folder: the answer stands.
    if (dir) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { console.error(`merged tree: ${dir} left behind: ${words(e.message)}`); }
  }
}
