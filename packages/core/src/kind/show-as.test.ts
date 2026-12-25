// *Show as* and the reader's rules: the precedence, the kinds.json envelope
// (version guard, cap that refuses and never evicts, quarantine) and what the file may hold.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS } from '../contracts/kinds.ts';
import type { KindRule } from './detect.ts';
import {
  KINDS_CAP,
  KINDS_FILE_VERSION,
  clearShowAs,
  detectFileKind,
  emptyKindsEnvelope,
  folderKindGlob,
  foldedPathKey,
  kindPathKey,
  parseKindsFile,
  quarantinePathFor,
  serializeKindsFile,
  setShowAs,
  ruleReadFor,
  showAsFor,
} from './show-as.ts';
import type { KindsEnvelope } from './show-as.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array): string => new TextDecoder().decode(b);
const must = (r: ReturnType<typeof setShowAs>): KindsEnvelope => {
  assert.ok(r.ok, 'ok' in r && !r.ok ? r.notice : '');
  return r.envelope;
};

const JSONL = '/Users/sam/.claude/projects/x/session.jsonl';
const RULES: KindRule[] = [
  { glob: '/Users/sam/.claude/projects/**/*.jsonl', is: 'transcript', read: true },
  { glob: '/Users/sam/.claude/**', is: 'report' },
];

test('a rule beats detection', () => {
  assert.equal(detectFileKind({ path: JSONL, head: enc('{"a":1}\n') }).kind, 'data');
  assert.equal(detectFileKind({ path: JSONL, head: enc('{"a":1}\n'), rules: RULES }).kind, 'transcript');
});

test('two rules matching one path: the first in file order wins', () => {
  assert.equal(detectFileKind({ path: JSONL, head: enc(''), rules: RULES }).kind, 'transcript');
  assert.equal(detectFileKind({ path: JSONL, head: enc(''), rules: [...RULES].reverse() }).kind, 'report');
});

test('show as beats a rule; clearing it restores the rule\'s kind', () => {
  const choices = must(setShowAs(emptyKindsEnvelope(), JSONL, 'code'));
  const withChoice = detectFileKind({ path: JSONL, head: enc(''), rules: RULES, choices });
  assert.equal(withChoice.kind, 'code');
  assert.deepEqual(withChoice.reasons.find((r) => r.decisive)?.signal, 'show as');
  const cleared = clearShowAs(choices, JSONL);
  assert.equal(showAsFor(cleared, JSONL), undefined);
  assert.equal(detectFileKind({ path: JSONL, head: enc(''), rules: RULES, choices: cleared }).kind, 'transcript');
});

test('show as for one file leaves its neighbours alone', () => {
  const choices = must(setShowAs(emptyKindsEnvelope(), JSONL, 'code'));
  assert.equal(detectFileKind({ path: '/Users/sam/.claude/projects/x/other.jsonl', head: enc(''), rules: RULES, choices }).kind, 'transcript');
});

test('rules match the way paths are compared: case, ., .., //, Unicode normalisation', () => {
  const rule = (glob: string): KindRule[] => [{ glob, is: 'log' }];
  const kind = (path: string, glob: string): string => detectFileKind({ path, head: enc(''), rules: rule(glob) }).kind;
  // Case: a case-insensitive volume names one folder two ways.
  assert.equal(kind('/Users/sam/notes/a.md', '/Users/sam/Notes/**'), 'log');
  assert.equal(kind('/Users/sam/Notes/A.MD', '/users/sam/notes/*.md'), 'log');
  // . / .. / // in the path being opened
  assert.equal(kind('/Users/sam//notes/./x/../a.md', '/Users/sam/notes/*.md'), 'log');
  assert.equal(kind('/Users/sam/notes/../notes/a.md', '/Users/sam/notes/*.md'), 'log');
  // A path that climbs out of the folder does not match it.
  assert.notEqual(kind('/Users/sam/notes/../other/a.md', '/Users/sam/notes/**'), 'log');
  // Unicode: composed and decomposed spellings are the same folder.
  assert.equal(kind('/n/café/a.md', '/n/café/**'), 'log');
  assert.equal(kind('/n/café/a.md', '/n/café/**'), 'log');
  // The control: nothing else matches.
  assert.notEqual(kind('/Users/sam/other/a.md', '/Users/sam/notes/**'), 'log');
});

test('reasons name the reader\'s own spelling of the rule\'s glob and of the path, not the folded one', () => {
  const r = detectFileKind({ path: '/Users/sam/Notes/README.md', head: enc(''), rules: [{ glob: '/Users/sam/Notes/**', is: 'log' }] });
  assert.equal(r.reasons.find((x) => x.signal === 'reader rule')?.at, '/Users/sam/Notes/**');
  assert.equal(r.reasons.find((x) => x.signal === 'file name')?.at, 'README.md');
});

test('detectFileKind with no rules and no choices is detectKind', () => {
  assert.equal(detectFileKind({ path: '/a/CHANGELOG.md', head: enc('') }).kind, 'changelog');
});

test('a kind is kept under the file\'s own path: ., .. and // resolved, its case kept', () => {
  assert.equal(kindPathKey('/A//b/./c/../D.md'), '/A/b/D.md');
  assert.equal(foldedPathKey('/n/café.md'), foldedPathKey('/n/CAFÉ.md'));
  assert.equal(kindPathKey('/a/../../x'), '/a/../../x'); // above the root: kept as normalised, never guessed at
  const e = must(setShowAs(emptyKindsEnvelope(), '/Users/sam/Notes/A.md', 'log'));
  assert.equal(showAsFor(e, '/Users/sam//Notes/./A.md'), 'log');
  assert.equal(showAsFor(e, '/Users/sam/Notes/a.md'), undefined, 'where case tells files apart, that is another file');
});

test('a kind an earlier Marxy kept under a folded path stands for the file until one is chosen again', () => {
  const old = parseKindsFile(enc(JSON.stringify({ version: 1, kinds: { '/n/readme.md': 'log', 'c:/r/plan.md': 'notes' } }))).envelope;
  assert.equal(showAsFor(old, '/n/README.md'), 'log');
  assert.equal(showAsFor(old, 'C:/r/Plan.md'), 'notes');
  // Written and read back it still answers for each spelling.
  const reread = parseKindsFile(serializeKindsFile(old)).envelope;
  assert.equal(showAsFor(reread, '/n/README.md'), 'log');
  const chosen = must(setShowAs(reread, '/n/README.md', 'diff'));
  assert.deepEqual(Object.keys(chosen.kinds).sort(), ['/n/README.md', 'c:/r/plan.md']);
  assert.equal(showAsFor(chosen, '/n/readme.md'), undefined);
  assert.equal(showAsFor(clearShowAs(reread, 'C:/r/Plan.md'), 'C:/r/Plan.md'), undefined);
  // A name that is all lower case is told from a folded one once it is chosen.
  const lower = parseKindsFile(serializeKindsFile(must(setShowAs(reread, '/n/readme.md', 'diff')))).envelope;
  assert.equal(showAsFor(lower, '/n/readme.md'), 'diff');
  assert.equal(showAsFor(lower, '/n/README.md'), undefined);
});

test('show as takes only a kind', () => {
  const r = setShowAs(emptyKindsEnvelope(), '/a.md', 'ai' as never);
  assert.equal(r.ok, false);
});

test('at the cap a new choice is refused with a notice naming the cap, and no earlier choice is lost', () => {
  let e = emptyKindsEnvelope();
  const kinds: Record<string, (typeof KINDS)[number]> = {};
  for (let i = 0; i < KINDS_CAP; i++) kinds[`/f${i}.md`] = 'log';
  e = { ...e, kinds };
  const before = { ...e.kinds };
  const refused = setShowAs(e, '/one-more.md', 'diff');
  assert.equal(refused.ok, false);
  assert.match(!refused.ok ? refused.notice : '', new RegExp(String(KINDS_CAP)));
  assert.deepEqual(e.kinds, before, 'the envelope is untouched');
  assert.equal(Object.keys(e.kinds).length, KINDS_CAP);
  // Changing a file already kept is allowed at the cap: it grows nothing.
  const changed = must(setShowAs(e, '/f0.md', 'diff'));
  assert.equal(Object.keys(changed.kinds).length, KINDS_CAP);
  assert.equal(changed.kinds['/f0.md'], 'diff');
  // Clearing one makes room for a new one.
  assert.ok(setShowAs(clearShowAs(e, '/f1.md'), '/one-more.md', 'diff').ok);
  // The file read back from bytes obeys the same cap and still holds every entry.
  const reread = parseKindsFile(serializeKindsFile(e));
  assert.equal(reread.kind, 'ok');
  assert.equal(Object.keys(reread.envelope.kinds).length, KINDS_CAP);
});

test('a corrupt kinds.json is quarantined (bytes kept) and the envelope starts empty', () => {
  for (const bad of [enc('{not json'), new Uint8Array([0xff, 0xfe, 0x00]), enc('[]'), enc('null'), enc('{"kinds":{}}'), enc('{"version":1,"kinds":[]}'), enc('{"version":"1"}')]) {
    const r = parseKindsFile(bad);
    assert.equal(r.kind, 'quarantined', dec(bad));
    assert.deepEqual(r.envelope, emptyKindsEnvelope());
    if (r.kind === 'quarantined') assert.deepEqual([...r.quarantineBytes], [...bad]);
  }
  assert.match(quarantinePathFor('/data/kinds.json', 123), /\.bad-123$/);
});

test('a newer version is read, flagged read-only, and a kind outside the set is ignored and listed', () => {
  const r = parseKindsFile(enc(JSON.stringify({ version: 2, kinds: { '/a.md': 'log', '/b.md': 'verse', '/c.md': 3 } })));
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') return;
  assert.equal(r.newerVersion, true);
  assert.deepEqual(r.envelope.kinds, { '/a.md': 'log' });
  assert.deepEqual((r as { ignored?: string[] }).ignored, ['verse', '3']);
  const current = parseKindsFile(enc(JSON.stringify({ version: KINDS_FILE_VERSION, kinds: {} })));
  assert.equal(current.kind === 'ok' && current.newerVersion, false);
  assert.equal(parseKindsFile(enc('{"version":1}')).kind, 'ok');
});

test('kinds.json holds a kind and nothing else: version and path -> kind, no value, no tool name', () => {
  let e = emptyKindsEnvelope();
  e = must(setShowAs(e, '/Users/sam/.claude/projects/a.jsonl', 'transcript'));
  e = must(setShowAs(e, '/Users/sam/Notes/b.md', 'notes'));
  const text = dec(serializeKindsFile(e));
  const parsed = JSON.parse(text) as Record<string, unknown>;
  assert.deepEqual(Object.keys(parsed).sort(), ['folded', 'kinds', 'version']);
  assert.deepEqual(parsed.folded, [], 'no key here is an earlier Marxy\'s folded one');
  const values = Object.values(parsed.kinds as Record<string, unknown>);
  for (const v of values) assert.ok((KINDS as readonly string[]).includes(v as string), String(v));
  assert.deepEqual(Object.keys(parsed.kinds as object), ['/Users/sam/.claude/projects/a.jsonl', '/Users/sam/Notes/b.md']);
  assert.ok(text.endsWith('\n'));
  // Round trip.
  const back = parseKindsFile(serializeKindsFile(e));
  assert.deepEqual(back.envelope, e);
  // Foreign top-level and per-entry fields in a file are not carried into the next write.
  const foreign = parseKindsFile(enc(JSON.stringify({ version: 1, model: 'x', kinds: { '/a.md': 'log' }, extra: { author: 'Ada' } })));
  assert.deepEqual(Object.keys(JSON.parse(dec(serializeKindsFile(foreign.envelope)))).sort(), ['folded', 'kinds', 'version']);
});

test('folderKindGlob writes the folder\'s tree with the home folder as ~', () => {
  assert.equal(folderKindGlob('/Users/sam/.claude/projects', '/Users/sam'), '~/.claude/projects/**');
  assert.equal(folderKindGlob('/Users/sam', '/Users/sam'), '~/**');
  assert.equal(folderKindGlob('/Users/sama/x/', '/Users/sam'), '/Users/sama/x/**');
  assert.equal(folderKindGlob('/srv/logs', '/'), '/srv/logs/**');
  assert.equal(folderKindGlob('/', '/Users/sam'), '/**');
});

test("a rule's read is the first matching rule's, matched as its kind is (a JSONL session opens in Read by a rule)", () => {
  assert.equal(ruleReadFor(JSONL, RULES), true, 'the transcript rule says read');
  assert.equal(ruleReadFor('/Users/sam/.claude/settings.json', RULES), undefined, 'the second rule matches and says nothing');
  assert.equal(ruleReadFor('/elsewhere/a.jsonl', RULES), undefined, 'no rule matches');
  assert.equal(ruleReadFor(JSONL.toUpperCase(), RULES), true, 'case folded as for the kind');
  assert.equal(ruleReadFor(JSONL, [{ glob: '/Users/sam/**', is: 'nonsense', read: false }, ...RULES]), true, 'a rule naming no kind is skipped');
  assert.equal(ruleReadFor(JSONL, [{ glob: '/Users/sam/**', is: 'data', read: false }, ...RULES]), false, 'the first match wins');
});

test('a choice kept under a backslash path by an earlier build is found under the slashed path', () => {
  const loaded = parseKindsFile(new TextEncoder().encode(JSON.stringify({ version: 1, kinds: { 'C:\\Notes\\a.md': 'log' } })));
  assert.equal(loaded.kind, 'ok');
  assert.equal(showAsFor(loaded.envelope, 'C:/Notes/a.md'), 'log');
});
