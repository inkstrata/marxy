import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { byteOfLine, excerpt, findPattern, fuzzy, lineCount, lineHits, lineOfByte, lineQuery, linesOf } from './refs.ts';
import { footHints, KEEP_IN, SCOPES, scopeOf } from './scopes.ts';

test('the first character picks the scope; anything else is Go', () => {
  assert.deepEqual(
    SCOPES.map((s) => s.mark),
    ['>', '@', ':', '/', '#', '=', '!', '%', '~', '&', '?'],
  );
  assert.equal(scopeOf('').scope.id, 'go');
  assert.equal(scopeOf('watcher').scope.id, 'go');
  assert.equal(scopeOf(' >x').scope.id, 'go', 'a leading space never picks one');
  assert.deepEqual([scopeOf('>save ').scope.id, scopeOf('>save ').q], ['cmd', 'save']);
  assert.deepEqual([scopeOf('#debounce').scope.id, scopeOf('#debounce').q], ['grep', 'debounce']);
  assert.deepEqual([scopeOf('/re/i').scope.id, scopeOf('/re/i').q], ['find', 're/i']);
  assert.equal(scopeOf('&').scope.label, 'Read this as');
  assert.equal(KEEP_IN.grep, 'search');
  assert.equal(KEEP_IN.outline, 'outline');
  assert.equal(KEEP_IN.cmd, undefined);
  assert.deepEqual(footHints('tx')[0], ['Enter', 'stage the change; the file is not changed yet']);
});

test('lines and ranges; written references', () => {
  assert.deepEqual(lineQuery('120'), { from: 120, to: null });
  assert.deepEqual(lineQuery('40-52'), { from: 40, to: 52 });
  assert.deepEqual(lineQuery('40 – 52'), { from: 40, to: 52 });
  assert.deepEqual(lineQuery('52-40'), { from: 40, to: 52 }, 'a range written the other way round is the same lines');
  assert.deepEqual(lineQuery('7-7'), { from: 7, to: null });
  assert.equal(lineQuery('5-0'), null);
  assert.equal(lineQuery('0'), null);
  assert.equal(lineQuery('x12'), null);
});

test('find patterns: a regular expression between slashes, a capital makes it exact', () => {
  const lower = findPattern('debounce').re!;
  assert.ok(lower.flags.includes('i'));
  assert.ok(lower.test('DEBOUNCE'));
  const exact = findPattern('Debounce').re!;
  assert.ok(!exact.flags.includes('i'));
  assert.equal(lineHits(['debounce Debounce'], exact).length, 1);
  const re = findPattern('/de(b|c)ounce/i').re!;
  assert.ok(re.flags.includes('i') && re.flags.includes('g'));
  assert.equal(lineHits(['DEBOUNCE, decounce'], re).length, 2);
  assert.ok(findPattern('/(/').error);
  assert.equal(findPattern('').re, null);
});

test('lines of bytes: LF, CRLF and a lone CR each end one; a final break opens none', () => {
  const b = new TextEncoder().encode('one\r\ntwo\rthree\nfour\n');
  assert.equal(lineCount(b), 4);
  assert.equal(byteOfLine(b, 1), 0);
  assert.equal(byteOfLine(b, 2), 5);
  assert.equal(byteOfLine(b, 3), 9);
  assert.equal(byteOfLine(b, 4), 15);
  assert.equal(byteOfLine(b, 5), null);
  assert.equal(lineOfByte(b, 10), 3);
  assert.equal(lineCount(new Uint8Array()), 0);
  assert.deepEqual(linesOf('a\r\nb\rc\n'), ['a', 'b', 'c']);
});

test('excerpts and the fuzzy match', () => {
  assert.deepEqual(excerpt('the quick brown fox', 10, 5, 4, 4), { before: '…ick ', match: 'brown', after: ' fox' });
  const m = fuzzy('rollb', 'Rollback')!;
  assert.deepEqual(m.idx, [0, 1, 2, 3, 4]);
  assert.equal(fuzzy('zz', 'Rollback'), null);
  assert.ok(fuzzy('src wat', 'src/watcher.ts')!.score > fuzzy('swt', 'src/watcher.ts')!.score);
});
