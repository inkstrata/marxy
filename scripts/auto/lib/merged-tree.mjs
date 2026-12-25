// The tree a merge would make, checked before it is made. Two pull requests that are green alone can be red together:
// each one's `ci` ran over the `main` of its day. Nothing here touches a branch, a worktree or the network, and every
// doubt is a reason to hold: a missing commit, a check that cannot run, a time limit reached.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

/**
 * The checks of `pnpm check` that read files alone, and need no package but `typescript`. They run as the merged tree has
 * them, not as `main` does: a pull request that moves code changes a check's own list with it (about one in five does), and
 * `main`'s copy would hold it for good. So this runs the pull request's code as whoever runs the gate, and it is no
 * sandbox: a script could find that login. What it trusts is what the merge trusts, since it comes last, when the same
 * code would be on `main` a moment later and the nightly run would execute it on this machine.
 */
export const FILE_CHECKS = ['boundaries', 'one-parse', 'text-owner', 'tokens', 'csp', 'commonplace', 'listeners', 'coupling', 'shell-can',
  'scale', 'whole-store', 'path-holders'].map((name) => `scripts/check-${name}.mjs`);
// What Node needs to start, so that no token of the gate is handed over or printed by a check that fails.
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(path|systemroot|windir|temp|tmp|tmpdir)$/i.test(k)));
/**
 * One line, with every absolute path cut to its last part: the reason goes to a public dashboard, and the folders of this
 * machine (the temporary one, the clone) can hold a person's name.
 */
export const words = (text) => String(text ?? '').replace(/(?:file:\/\/\/?|\b(?=[a-z]:[\\/])|(?<![\w.*/-])(?=\/[^\s/]+\/))[^'"()\n]*[\\/]/gi, '').replace(/\s+/g, ' ').trim().slice(0, 900);

/**
 * Why merging `head` into `base` has to wait, in one line, or null when the merged tree passes every check. Both are full
 * commit ids that the clone at `repo` already has. It never throws.
 */
export function mergedTreeHold({ base, head, repo, checks = FILE_CHECKS, limitMs = 120_000, tmp = os.tmpdir() }) {
  const until = Date.now() + limitMs;
  let dir;
  const run = (cmd, args, opts) => {
    const timeout = until - Date.now();
    if (timeout <= 0) throw Object.assign(new Error('out of time'), { code: 'ETIMEDOUT' });
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20, windowsHide: true, killSignal: 'SIGKILL', ...opts, timeout });
  };
  try {
    for (const id of [base, head]) if (!/^[0-9a-f]{40}$/i.test(String(id))) return `merged tree not checked: no commit id (${words(id)})`;
    // The real path: half of the checks do nothing when they are started through a link, and macOS's temporary folder is one.
    dir = fs.realpathSync(fs.mkdtempSync(path.join(tmp, 'marxy-merged-')));
    const [tree, made] = ['tree', 'objects'].map((name) => path.join(dir, name));
    for (const d of [tree, made]) fs.mkdirSync(d);
    const [gitDir, objects] = run('git', ['rev-parse', '--path-format=absolute', '--git-dir', '--git-path', 'objects'], { cwd: repo }).trim().split('\n');
    // The merge's new objects and its index live in the temporary folder too, so the clone is left as it was.
    const env = { ...process.env, GIT_DIR: gitDir, GIT_WORK_TREE: tree, GIT_INDEX_FILE: path.join(dir, 'index'), GIT_OBJECT_DIRECTORY: made, GIT_ALTERNATE_OBJECT_DIRECTORIES: objects };
    const git = (...args) => run('git', ['-c', 'core.longpaths=true', ...args], { cwd: tree, env });
    let merged;
    try { merged = git('merge-tree', '--write-tree', '--name-only', '--no-messages', base, head); } catch (e) {
      const [id, ...files] = String(e.stdout ?? '').split('\n').filter(Boolean);
      if (e.status === 1 && /^[0-9a-f]{40}$/.test(id)) return `conflicts with main in ${words(files.join(', '))}`;
      throw e;
    }
    git('read-tree', '--reset', '-u', merged.trim());
    // A copy and not a link: deleting a folder that holds a link into the clone's packages is not a risk worth taking.
    const from = path.dirname(createRequire(import.meta.url).resolve('typescript/package.json'));
    for (const f of ['package.json', 'lib/typescript.js']) fs.cpSync(path.join(from, f), path.join(tree, 'node_modules/typescript', f));
    for (const check of checks) {
      const [script, name] = [path.join(tree, check), path.basename(check, '.mjs')];
      // Taken out by the pull request, and out of `pnpm check` with it. One that is only missing is held below.
      if (!fs.existsSync(script) && !fs.readFileSync(path.join(tree, 'scripts/check.mjs'), 'utf8').includes(name)) continue;
      try {
        // Each says what it looked at when it passes, so silence is a check that never ran.
        if (!run(process.execPath, [script], { cwd: tree, env: ENV }).trim()) return `merged tree not checked: ${name} said nothing, so it may not have run`;
      } catch (e) {
        if (e.code === 'ETIMEDOUT') throw e;
        return `red once merged with main: ${name}: ${words(`${e.stdout ?? ''}${e.stderr ?? ''}`) || words(e.message)}`;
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
