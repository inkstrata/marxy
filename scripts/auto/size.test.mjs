// A guard against the orchestration, and what every agent has to read, outgrowing the product. Counts are printed either way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// The owner asked for presence checks and cleanup on 2026-11-27, so the limit went from 1,200 to 1,500.
const CODE_LIMIT = 1500;
// Claude Code's own advice is under 200 lines for a file every session loads: a longer one is followed less well.
const GUIDE_LIMIT = { lines: 200, words: 1200 };
const CLAUDE_LIMIT = 7500;

function walk(dir, keep) {
  let names;
  try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return names.flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return ['node_modules', 'worktrees'].includes(e.name) ? [] : walk(p, keep);
    return keep(e.name) ? [p] : [];
  });
}

const words = (files) => files.reduce((n, f) => n + (fs.readFileSync(f, 'utf8').match(/\S+/g) ?? []).length, 0);
// Lines of code: blank lines and lines that are only a comment don't count, so explaining why stays free.
const COMMENT = /^\s*(\/\/|\/\*|\*|#|<#|#>|<!--)/;
const codeLines = (files) => files.reduce((n, f) => n + fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim() && !COMMENT.test(l)).length, 0);

test('scripts/auto code stays small', () => {
  const files = walk(path.join(root, 'scripts', 'auto'), (n) => /\.(mjs|ps1|sh)$/.test(n) && !n.endsWith('.test.mjs'));
  const total = codeLines(files);
  console.log(`scripts/auto: ${total} lines of code in ${files.length} files (limit ${CODE_LIMIT})`);
  assert.ok(total <= CODE_LIMIT, `scripts/auto has ${total} lines, over ${CODE_LIMIT}`);
});

test('the guide every session reads stays short', () => {
  const file = path.join(root, 'AGENTS.md');
  const [lines, count] = [fs.readFileSync(file, 'utf8').split('\n').length - 1, words([file])];
  console.log(`AGENTS.md: ${lines} lines, ${count} words (limits ${GUIDE_LIMIT.lines} and ${GUIDE_LIMIT.words})`);
  assert.ok(lines < GUIDE_LIMIT.lines && count <= GUIDE_LIMIT.words, `AGENTS.md has ${lines} lines and ${count} words: move what only one part of the tree needs to .claude/rules/`);
});

test('the skills, agents and rules stay small', () => {
  const files = walk(path.join(root, '.claude'), (n) => n.endsWith('.md'));
  const total = words(files);
  console.log(`.claude: ${total} words in ${files.length} files (limit ${CLAUDE_LIMIT})`);
  assert.ok(total <= CLAUDE_LIMIT, `.claude has ${total} words, over ${CLAUDE_LIMIT}: cut before you add`);
});
