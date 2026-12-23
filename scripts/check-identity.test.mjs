// The shapes a person's or an AI tool's name arrives in are refused, and ordinary prose about either is not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { branchProblems, lineProblems, messageProblems } from './check-identity.mjs';

const homes = new Set(['ada']);
const count = (line) => lineProblems(line, homes).length;

test('a git identity with a real address is refused, a no-reply or reserved one is not', () => {
  assert.equal(count('Author: Jo Doe <jo.doe@company.co>'), 1);
  assert.equal(count('+Signed-off-by: Jo Doe <jo@mail.com>'), 1);
  assert.equal(count('Author: inkstrata <inkstrata@users.noreply.github.com>'), 0);
  assert.equal(count('Co-authored-by: Priya <priya@reader.example>'), 0);
});

test('a home folder is refused unless its name is a made-up one, however the path is spelled', () => {
  for (const path of ['/Users/jo/Dev', 'C:\\Users\\jo\\x', "'C:\\\\Users\\\\jo'", '/home/jo/x', '-Users-jo-Dev-marxy']) assert.equal(count(path), 1, path);
  for (const path of ['/Users/ada/Dev', 'c:\\users\\ADA\\x', '/home/ada', '-Users-ada-Dev-marxy', '~/home/x', '/Users/<name>/x']) assert.equal(count(path), 0, path);
});

test('an author credit is refused in a comment, and prose that says what wrote a file is not', () => {
  for (const line of [' * @author Jo', '// Written by Jo Doe', '# Author: Jo']) assert.equal(count(line), 1, line);
  for (const line of ['// written by the store when it closes', 'the sample is written by Windows', 'Author: is a header field']) assert.equal(count(line), 0, line);
});

test('AI attribution is refused in a file and in a commit message, and naming a tool is not', () => {
  for (const line of ['Co-Authored-By: Claude <noreply@anthropic.com>', 'Generated with [Claude Code](https://claude.com)', 'Claude-Session: https://claude.ai/code/session_1']) {
    assert.ok(count(line) > 0, line);
    assert.equal(messageProblems(`fix(x): y\n\n${line}`).length, 1, line);
  }
  assert.equal(count('Skills live in .claude/skills, for Claude Code.'), 0);
  assert.deepEqual(messageProblems('fix(x): read a Claude transcript'), []);
});

test('a branch named after an AI tool is refused', () => {
  for (const b of ['claude/confident-name', 'codex/fix', 'copilot/fix-1']) assert.equal(branchProblems(b).length, 1, b);
  for (const b of ['agent/claude-transcripts', 'main', '']) assert.equal(branchProblems(b).length, 0, b);
});
