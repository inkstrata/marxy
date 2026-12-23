// Nothing in the repository names the people or the tools that made it: no git identity with a real address, no real
// person's home folder, no author credit, no AI attribution, and no branch named after an AI tool. The name a person
// goes by cannot be listed here without publishing it, so the shapes a name arrives in are what is checked; a bare name
// in prose is for the writer and the reviewer to refuse (AGENTS.md, Conventions). usage: node scripts/check-identity.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fail, fix, sh } from './lib/repo.mjs';

const TOOLS = 'claude|anthropic|copilot|codex|openai|chatgpt|cursor|gemini|devin';
const IDENTITY = /^[+\- ]?\s*(?:Author|Committer|Signed-off-by|Co-authored-by):\s.*<([^<>\s]+@[^<>\s]+)>/i;
// Reserved names, and GitHub's no-reply addresses, reach nobody.
const NOBODY = /(?:@|\.)(?:example(?:\.(?:com|org|net))?|invalid|test|localhost)$|@users\.noreply\.github\.com$/i;
const HOME = /(?:[\\/]Users[\\/]+|(?<![\w.~-])\/home\/)([A-Za-z][A-Za-z0-9._-]*)|-Users-([A-Za-z0-9._]+)-/gi;
const CREDIT = /(?:^|\s|\*)@author\b|^\s*(?:\/\/|\/?\*+|#+|<!--)\s*(?:(?:[Ww]ritten|[Cc]reated|[Aa]uthored|[Mm]aintained) by|[Aa]uthors?:)\s+[A-Z]/;
const ATTRIBUTION = new RegExp(`co-authored-by:.*(?:${TOOLS})|(?:generated|created|written) (?:with|by) \\[?(?:${TOOLS})\\b|^claude-session:|claude\\.ai/code/session`, 'i');
const TOOL_BRANCH = new RegExp(`^(?:${TOOLS})[/-]`, 'i');

/** What one line gives away, as messages. @param {string} line @param {Set<string>} homes made-up home folder names */
export function lineProblems(line, homes) {
  const out = [];
  const address = IDENTITY.exec(line)?.[1];
  if (address && !NOBODY.test(address)) out.push('a git identity with a real address');
  for (const m of line.matchAll(HOME)) if (!homes.has((m[1] ?? m[2]).toLowerCase())) out.push(`the home folder "${m[1] ?? m[2]}"`);
  if (CREDIT.test(line)) out.push('an author credit');
  if (ATTRIBUTION.test(line)) out.push('an AI attribution');
  return out;
}

/** A commit message's or a branch name's problems. */
export const messageProblems = (text) => (text.split('\n').some((l) => ATTRIBUTION.test(l)) ? ['an AI attribution'] : []);
export const branchProblems = (name) => (TOOL_BRANCH.test(name) ? [`the branch "${name}" is named after an AI tool`] : []);

// Pages and texts quoted from elsewhere keep their own bylines; this check and its test spell what they refuse.
const QUOTED = [':!docs/research/*/sources/*', ':!licences', ':!fonts', ':!patches', ':!scripts/check-identity*.mjs'];
const CANDIDATE = `users[\\\\/]|/home/|-users-|authors?:|committer:|signed-off-by:|co-authored-by:|@author|(written|created|authored|maintained|generated) (by|with) |claude-session:|claude\\.ai/code`;

function treeProblems(homes) {
  let found = '';
  try {
    found = execFileSync('git', ['grep', '-IinE', '--no-color', CANDIDATE, '--', '.', ...QUOTED], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
  } catch (e) { if (e.status !== 1) throw e; } // 1: no line matches
  const problems = [];
  for (const hit of found.split('\n')) {
    const m = /^(.+?):(\d+):(.*)$/.exec(hit);
    if (m) for (const p of new Set(lineProblems(m[3], homes))) problems.push(`${m[1]}:${m[2]}: ${p}`);
  }
  return problems;
}

if (import.meta.main) {
  const homes = new Set(JSON.parse(readFileSync(join(ROOT, 'scripts/allowlists/home-folders.json'), 'utf8')).names);
  // GitHub's checkout of a pull request is detached, and names the branch in the environment.
  const branch = process.env.GITHUB_HEAD_REF || sh('git branch --show-current', { soft: true });
  const problems = [...treeProblems(homes), ...branchProblems(branch)];
  // The commits of this branch, where origin/main is here to say which they are (a shallow CI checkout has none).
  for (const c of sh('git rev-list origin/main..HEAD', { soft: true }).split('\n').filter(Boolean)) {
    const [who, ...body] = sh(`git log -1 --format=%an%x20%cn%n%B ${c}`).split('\n');
    if (new RegExp(TOOLS, 'i').test(who)) problems.push(`commit ${c.slice(0, 8)}: its author or committer is an AI tool`);
    for (const p of messageProblems(body.join('\n'))) problems.push(`commit ${c.slice(0, 8)}: ${p}`);
  }
  if (problems.length) problems[problems.length - 1] += fix('say "the owner" or a role; a made-up home folder goes in scripts/allowlists/home-folders.json; branches are agent/<name>; drop attribution lines');
  if (fail(problems)) process.exit(1);
  console.log('identity ok');
}
