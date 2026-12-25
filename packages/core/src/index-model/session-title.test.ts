// The title a session gives itself, read from its end. The lines are written by hand in the shapes tools publish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SESSION_TITLE_BYTES, sessionTitleIn, sessionTitleOf } from './session-title.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const lines = (...rows: unknown[]): string => rows.map((r) => `${typeof r === 'string' ? r : JSON.stringify(r)}\n`).join('');
const ai = (aiTitle: unknown) => ({ type: 'ai-title', aiTitle, sessionId: 's' });
const custom = (customTitle: unknown) => ({ type: 'custom-title', customTitle, sessionId: 's' });
const summary = (text: unknown) => ({ type: 'summary', summary: text, leafUuid: 'u' });
const prompt = (content: string) => ({ type: 'user', message: { role: 'user', content } });
const titleOf = (...rows: unknown[]): string | null => sessionTitleIn(enc(lines(...rows)), true);

test('each line that names a session gives its title, and the newest wins', () => {
  assert.equal(titleOf(prompt('hello'), ai('Plan the move')), 'Plan the move');
  assert.equal(titleOf(summary('Plan the move'), prompt('hello')), 'Plan the move');
  assert.equal(titleOf(custom('My move'), prompt('hello')), 'My move');
  assert.equal(titleOf(ai('First'), prompt('hello'), ai('Second')), 'Second');
  assert.equal(titleOf(ai('First'), summary('Second')), 'Second');
});

test("the reader's own title comes before a newer one of the tool's, until it is taken back", () => {
  assert.equal(titleOf(custom('Mine'), ai('The tool’s'), summary('Its summary')), 'Mine');
  assert.equal(titleOf(custom('Mine'), custom('Mine, again'), ai('The tool’s')), 'Mine, again');
  assert.equal(titleOf(custom('Mine'), ai('The tool’s'), custom('')), 'The tool’s');
  assert.equal(titleOf(custom('Mine'), custom('  ')), '', 'taken back, with no other');
});

test('a session that says no title has none, and neither has a file of something else', () => {
  assert.equal(titleOf(prompt('hello')), null);
  assert.equal(sessionTitleIn(new Uint8Array(), true), null);
  assert.equal(titleOf({ type: 'summary', summary: 'a row of data' }), null, 'no id: not a session’s line');
  assert.equal(titleOf({ type: 'ai-title', aiTitle: 'x' }), null);
  assert.equal(titleOf(ai(7), custom(null), summary(['x'])), null, 'a title that is no string');
  assert.equal(titleOf([ai('in a list')], '"ai-title"', '{"type":"ai-title"'), null);
  assert.equal(titleOf(prompt('it wrote {"type":"custom-title","customTitle":"quoted","sessionId":"s"}')), null, 'words in a prompt name nothing');
});

test('a line cut at the start of what was read, or still being written at its end, is passed over', () => {
  const whole = lines(ai('One'), prompt('hello'));
  assert.equal(sessionTitleIn(enc(whole), false), null, 'the first line may have begun earlier');
  assert.equal(sessionTitleIn(enc(whole), true), 'One');
  assert.equal(sessionTitleIn(enc(JSON.stringify(ai('One'))), false), null);
  assert.equal(sessionTitleIn(enc(JSON.stringify(ai('One'))), true), 'One', 'a last line needs no newline');
  assert.equal(sessionTitleIn(enc(`${lines(ai('One'))}{"type":"ai-title","aiTitle":"Tw`), true), 'One');
  assert.equal(sessionTitleIn(enc(`é${lines(prompt('x'), ai('Zwölf')).replace(/\n/g, '\r\n')}`).subarray(1), false), 'Zwölf', 'cut inside a character, with CRLF');
});

test('a title is one line of at most 200 characters', () => {
  assert.equal(titleOf(ai('  a\n\tb\u0000\u001bc\u2028d ')), 'a b c d');
  assert.equal(titleOf(ai('\n \t')), null);
  const long = titleOf(ai('😀'.repeat(500)))!;
  assert.equal(Array.from(long).length, 200);
  assert.ok(long.endsWith('😀…'), 'cut between characters');
});

test('the most that is read costs a few milliseconds, whatever the lines hold', () => {
  const near = '{"type":"ai-title","aiTitle":'.repeat(4);
  const tail = enc(`${`${near}\n`.repeat(2000)}`).subarray(0, SESSION_TITLE_BYTES);
  const t0 = performance.now();
  assert.equal(sessionTitleIn(tail, true), null);
  assert.equal(sessionTitleIn(new Uint8Array(SESSION_TITLE_BYTES).fill(0x0a), true), null);
  assert.ok(performance.now() - t0 < 1000);
});

test('an entry goes by its title only when its session gave one', () => {
  assert.equal(sessionTitleOf({ path: '/s/a.jsonl', title: 'Plan' }), 'Plan');
  assert.equal(sessionTitleOf({ path: '/s/a.jsonl', title: 'a.jsonl' }), undefined);
  assert.equal(sessionTitleOf({ path: '/s/a.md', title: 'A heading' }), undefined);
});
