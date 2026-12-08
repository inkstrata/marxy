// The source half of `pnpm work installer`: resolve a ref, check it out in the installer's own worktree with main
// merged in when the ref lacks it, and install its dependencies. Used by installer-linux.mjs; installer-macos.mjs
// still carries its own copy of the same steps.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const out = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
const tryOut = (cmd, args, opts) => {
  try {
    return out(cmd, args, opts);
  } catch {
    return null;
  }
};
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status ?? r.signal ?? r.error?.message})`);
}

/** `builds/` folder name for a build: the `<yyyymmdd>-<hhmm>-<commit>` shape `pnpm work status` looks for. */
export function buildFolderName(date, sha) {
  const p = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}-${sha}`;
}

/**
 * Checks out `ref` (default origin/main after a fetch, else main) in `worktree`, detached, merging main in when the
 * ref lacks it, then installs dependencies. The worktree belongs to the installer: local changes in it stop the run.
 * Returns what was built from, for BUILD.txt.
 */
export function prepareSource({ repo, worktree, ref: wanted = null }) {
  if (spawnSync('git', ['-C', repo, 'fetch', '--quiet', 'origin'], { stdio: 'inherit' }).status !== 0) console.log('fetch failed; building from local refs');
  const mainRef = tryOut('git', ['-C', repo, 'rev-parse', '--verify', '--quiet', 'origin/main^{commit}']) ? 'origin/main' : 'main';
  const ref = wanted ?? mainRef;
  // Pinned once: other work moves these refs, and a build must be of the commits it reports.
  const refFull = tryOut('git', ['-C', repo, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  if (!refFull) throw new Error(`no such ref: ${ref}`);
  const mainFull = out('git', ['-C', repo, 'rev-parse', `${mainRef}^{commit}`]);
  console.log(`ref ${ref} (${refFull.slice(0, 7)}), ${mainRef} ${mainFull.slice(0, 7)}`);

  if (!existsSync(`${worktree}/.git`)) run('git', ['-C', repo, 'worktree', 'add', '--detach', worktree, mainFull]);
  if (out('git', ['-C', worktree, 'status', '--porcelain', '--untracked-files=no'])) throw new Error(`${worktree} has local changes; it belongs to the installer. Inspect it, then clean it.`);
  if (tryOut('git', ['-C', worktree, 'rev-parse', '-q', '--verify', 'MERGE_HEAD'])) run('git', ['-C', worktree, 'merge', '--abort']);
  run('git', ['-C', worktree, 'checkout', '--quiet', '--detach', refFull]);
  // A ref that already contains main needs no merge. Otherwise main comes in so the build has every fix already
  // landed; the merge commit is detached and on no branch.
  if (spawnSync('git', ['-C', repo, 'merge-base', '--is-ancestor', mainFull, refFull]).status !== 0) {
    const m = spawnSync('git', ['-C', worktree, 'merge', '--no-edit', '--no-ff', '-m', `local build: merge ${mainRef} (${mainFull.slice(0, 7)}) into ${ref} (${refFull.slice(0, 7)})`, mainFull], { stdio: 'inherit' });
    if (m.status !== 0) {
      spawnSync('git', ['-C', worktree, 'merge', '--abort'], { stdio: 'ignore' });
      throw new Error(`${ref} does not merge cleanly with ${mainRef}; build ${mainRef}, or merge it into the branch first`);
    }
  }
  const buildSha = out('git', ['-C', worktree, 'rev-parse', '--short=7', 'HEAD']);

  if (spawnSync('pnpm', ['install', '--frozen-lockfile', '--offline'], { cwd: worktree, stdio: 'inherit' }).status !== 0) {
    console.log('offline install failed; trying online');
    run('pnpm', ['install', '--frozen-lockfile'], { cwd: worktree });
  }
  return { ref, refFull, mainRef, mainFull, buildSha };
}
