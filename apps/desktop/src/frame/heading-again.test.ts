// A heading found again among its namesakes, in documents as they are written: which section the press would copy.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBuffer, parseMarkdown, sectionRange, type Heading } from '@marxy/core';
import { headingsOf, type HeadingMark } from './address.ts';
import { headingAgain, type Headed } from './heading-again.ts';

interface Doc extends Headed<HeadingMark> {
  readonly section: (mark: HeadingMark) => string;
}

function read(text: string): Doc {
  const buffer = createBuffer('/r/log.md', new TextEncoder().encode(text));
  const ast = parseMarkdown(buffer.bytes, { file: '/r/log.md' });
  const section = (mark: HeadingMark): string => {
    const node = ast.children.find((b): b is Heading => b.type === 'heading' && b.src.start === mark.start)!;
    const { start, end } = sectionRange(ast, node);
    return new TextDecoder().decode(buffer.bytes.subarray(start, end)).trimEnd();
  };
  return { rows: headingsOf(ast), buffer, section };
}

/** What a press copies of `was`'s heading number `at` once the file says `now`: its section, or nothing. */
function copied(was: string, at: number, now: string): string | undefined {
  const from = read(was);
  const to = read(now);
  assert.ok(from.rows[at], 'the test names a heading');
  const mark = headingAgain(from, at, to);
  return mark && to.section(mark);
}

const release = (name: string, ...items: string[]): string => `## ${name}\n\n### Changed\n\n${items.map((i) => `- ${i}\n`).join('')}\n`;
const log = (...releases: string[]): string => `# Changelog\n\n${releases.join('')}`;
const A = release('1.0', 'the first');
const B = release('0.9', 'the older');
const changed = (...items: string[]): string => `### Changed\n\n${items.map((i) => `- ${i}`).join('\n')}`;

test('a release added at the top and another at the bottom: each row copies the one it named', () => {
  const now = log(release('1.1', 'newer'), A, B, release('0.8', 'oldest'));
  assert.equal(copied(log(A, B), 2, now), changed('the first'));
  assert.equal(copied(log(A, B), 4, now), changed('the older'));
  assert.equal(copied(log(A), 2, log(release('1.1', 'newer'), A, B)), changed('the first'));
  const many = Array.from({ length: 9 }, (_, i) => release(`2.${i}`, `new ${i}`));
  assert.equal(copied(log(A, B), 2, log(...many, A, B, ...many)), changed('the first'));
});

test('releases that say the same are told by the release they stand under', () => {
  const same = (name: string): string => release(name, 'Bug fixes');
  const was = read(log(same('1.0'), same('0.9')));
  const now = read(log(same('1.2'), same('1.1'), same('1.0'), same('0.9'), same('0.8')));
  assert.equal(headingAgain(was, 2, now), now.rows[6]);
  assert.equal(headingAgain(was, 4, now), now.rows[8]);
});

test('typed in, with a release added above and below: found by what is left of it', () => {
  const typed = release('1.0', 'the first', 'and one more');
  const now = log(release('1.1', 'newer'), typed, B, release('0.8', 'oldest'));
  assert.equal(copied(log(A, B), 2, now), changed('the first', 'and one more'));
  assert.equal(copied(log(A, B), 4, now), changed('the older'));
  assert.equal(copied(log(A, B), 1, now), typed.trimEnd());
});

test('typed in at three places, and the section beside it too', () => {
  const was = log(release('1.0', 'one', 'two of them', 'three of them', 'four'), release('0.9', 'the older'));
  const now = log(release('1.0', 'zero', 'one', 'two of them', 'and a half', 'three of them', 'four', 'five'), release('0.9', 'the older ones'));
  assert.equal(copied(was, 2, now), changed('zero', 'one', 'two of them', 'and a half', 'three of them', 'four', 'five'));
  assert.equal(copied(was, 4, now), changed('the older ones'));
});

test('the heading named renamed: none, whatever else has its name', () => {
  assert.equal(copied(log(A, B), 2, log(A, B).replace('### Changed', '### Fixed')), undefined);
  assert.equal(copied(log(A, B), 2, log(A, B).replaceAll('### Changed', '### Fixed')), undefined);
  assert.equal(copied(log(A), 2, log(A).replace('### Changed', '### Changed\n\n- new\n\n### Fixed')), undefined, 'and another typed under its name');
});

test('the heading above it renamed: found by its words, and by nothing less when typed in', () => {
  assert.equal(copied(log(A, B), 2, log(A, B).replace('## 1.0', '## 1.0.1')), changed('the first'));
  assert.equal(copied(log(A, B), 2, log(A, B).replace('## 1.0', '## 1.0.1').replace('the first', 'the first one')), changed('the first one'));
  assert.equal(copied(log(A, B), 2, log(A, B).replace('## 1.0', '## 1.0.1').replace('the first', 'a first')), undefined);
});

test('both renamed: none', () => {
  assert.equal(copied(log(A, B), 2, log(release('1.0.1', 'the first').replace('Changed', 'Fixed'), B)), undefined);
});

test('a release cut from Unreleased: the row follows what it named, not what is typed under the old name', () => {
  const was = log(release('Unreleased', 'the first'), B);
  assert.equal(copied(was, 2, log(release('Unreleased', 'the next'), A, B)), changed('the first'));
  assert.equal(copied(was, 2, log(release('Unreleased', 'the next'), release('1.0', 'the first', 'and more'), B)), undefined, 'typed in as well: a doubt');
  assert.equal(copied(was, 1, log(release('Unreleased', 'something else altogether'), A, B)), undefined, 'Unreleased itself, with nothing of it left there');
  const cascade = log(release('1.1', 'the first'), release('1.0', 'the older'));
  assert.equal(copied(log(A, B), 2, cascade), changed('the first'), 'each release renamed to the name of the one above');
  assert.equal(copied(log(A, B), 2, cascade.replace('the first', 'a rewrite')), undefined);
});

test('the named one deleted: its namesake is not taken for it', () => {
  assert.equal(copied(log(A, B), 2, log('## 1.0\n\n', B)), undefined);
  assert.equal(copied(log(A, B), 4, log(A)), undefined);
  assert.equal(copied(log(A, '## 0.9\n\n'), 2, log('## 1.0\n\n', B)), undefined, 'and one typed in elsewhere');
});

const twins = (...bodies: string[]): string => `# Log\n\n## 1.0\n\n${bodies.map((b) => `### Changed\n\n${b}\n\n`).join('')}`;

test('the same heading twice under one: told by what each says, else none', () => {
  assert.equal(copied(twins('- one', '- two'), 2, twins('- new', '- one', '- two')), changed('one'));
  assert.equal(copied(twins('- one', '- two'), 2, twins('- two')), undefined);
  assert.equal(copied(twins('- one', '- two'), 2, twins('- two', '- three')), undefined, 'as many as before, all their headings alike, and it is gone');
  assert.equal(copied(twins('- one', '- two'), 3, twins('- two', '- three')), changed('two'));
  assert.equal(copied(twins('- one', '- one'), 2, twins('- one, changed', '- one')), changed('one, changed'));
  assert.equal(copied(twins('- one', '- one'), 2, twins('- one, changed', '- one, too')), undefined, 'two alike, both typed in');
  assert.equal(copied(twins('- one'), 2, twins('- one and more', '- one or less')), undefined, 'as much of it in either');
});

test('two sections put in one: it is neither', () => {
  assert.equal(copied(twins('- one', '- two'), 2, twins('- one\n- two')), undefined);
  assert.equal(copied(twins('- one', '- two'), 3, twins('- one\n- two')), undefined);
  assert.equal(copied(log(A, B), 4, log(release('1.0', 'the first', 'the older'))), undefined);
});

test('a file whose headings all say the same', () => {
  const notes = (...bodies: string[]): string => bodies.map((b) => `## Notes\n\n${b}\n\n`).join('');
  assert.equal(copied(notes('a', 'b', 'c'), 1, notes('b', 'c', 'd')), '## Notes\n\nb');
  assert.equal(copied(notes('a', 'b', 'c'), 0, notes('b', 'c', 'd')), undefined);
  assert.equal(copied(notes('a', 'bee', 'c'), 1, notes('new', 'a', 'bees', 'c')), '## Notes\n\nbees');
});

test('sections with nothing in them: by their place, while no other of the name came or went', () => {
  const empty = (name: string): string => `## ${name}\n\n### Changed\n\n`;
  const was = read(log(empty('1.0'), empty('0.9')));
  const now = read(`Typed above.\n\n${log(empty('1.0'), empty('0.9'))}`);
  assert.equal(headingAgain(was, 4, now), now.rows[4]);
  assert.equal(headingAgain(was, 2, read(log(empty('1.0'), release('0.9', 'filled in')))), undefined);
  assert.equal(copied(log(empty('1.0')), 2, log(A)), changed('the first'), 'the only one, filled in');
  assert.equal(copied(log(empty('Unreleased')), 2, log(empty('Unreleased'), A)), undefined);
});

test('levels skipped, and a level changed above or on it', () => {
  const was = '# Log\n\n#### Deep\n\nfirst\n\n## Part\n\n#### Deep\n\nsecond\n';
  assert.equal(copied(was, 1, `Intro.\n\n${was}\n#### Deep\n\nthird\n`), '#### Deep\n\nfirst');
  assert.equal(copied(was, 3, was.replace('## Part', '### Part')), '#### Deep\n\nsecond');
  assert.equal(copied(was, 1, was.replace('#### Deep', '### Deep')), undefined);
});

test('a new title over everything, line endings, and letters of more than one byte', () => {
  assert.equal(copied(log(A, B), 4, log(A, B).replace('# Changelog', '# Histoire été ✓')), changed('the older'));
  assert.equal(copied(log(A, B), 0, `${log(A, B)}More.\n`), `${log(A, B)}More.`.trimEnd());
  assert.equal(copied(log(A, B), 2, log(A, B).replaceAll('\n', '\r\n')), changed('the first').replaceAll('\n', '\r\n'));
});

test('typed in, whatever its lines end with: the same answers for CR, CRLF and LF', () => {
  const added = log(release('1.1', 'newer'), release('1.0', 'the first', 'and one more'), B);
  const other = log(release('1.1', 'newer'), release('1.0', 'something else'), B);
  for (const end of ['\n', '\r\n', '\r']) {
    const as = (text: string): string => text.replaceAll('\n', end);
    assert.equal(copied(as(log(A, B)), 2, as(added)), as(changed('the first', 'and one more')), JSON.stringify(end));
    assert.equal(copied(as(log(A, B)), 4, as(added)), as(changed('the older')), JSON.stringify(end));
    // All of what it said replaced, with a release added above: nothing is left to know it by.
    assert.equal(copied(as(log(A, B)), 2, as(other)), undefined, JSON.stringify(end));
  }
});

test('a heading with nothing under it in a quote is told by its place alone, like one outside it', () => {
  const plain = (...names: string[]): string => `# Log\n\n${names.map((n) => `## ${n}\n\n### Changed\n\n`).join('')}`;
  const quoted = (...names: string[]): string => plain(...names).replace(/^(?!# ).*$/gm, '> $&');
  for (const as of [plain, quoted]) {
    // A release added on top, or this one renamed and a new one typed under its old name: the two read the same.
    const was = read(as('1.0', '0.9'));
    assert.equal(headingAgain(was, 2, read(as('1.1', '1.0', '0.9'))), undefined);
    const now = read(as('1.0', '0.9').replace('# Log', '# The log'));
    assert.equal(headingAgain(was, 2, now), now.rows[2]);
  }
});

test('only the first headings listed, as the drawer does in a very long outline: none past them is guessed at', () => {
  const first = (doc: Doc, n: number): Headed<HeadingMark> => ({ rows: doc.rows.slice(0, n), buffer: doc.buffer });
  const notes = (...bodies: string[]): string => bodies.map((b) => `## Notes\n\n${b}\n\n`).join('');
  const was = read(notes('- a', '- same', '- same', '- same', '- e'));
  const now = read(notes('- new', '- a', '- same', '- same', '- same', '- e'));
  const got = headingAgain(first(was, 3), 2, first(now, 3));
  assert.ok(got === undefined || got === now.rows[3]);
});

test('the text as it was, or no such heading', () => {
  const was = read(log(A, B));
  assert.equal(headingAgain(was, 2, read(log(A, B)))?.start, was.rows[2]!.start);
  assert.equal(headingAgain(was, -1, was), undefined);
});

test('however the releases around it are added, taken out, moved or typed in, never the wrong one', () => {
  // Every section says its own number, so one taken for another shows. A fixed run of a small generator, not chance.
  let seed = 7;
  const next = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
  const item = (id: number): string => `- item ${String(id).padStart(3, '0')} of the list`;
  const some = (id: number): { name: string; body: string } => ({ name: `1.${next(4)}`, body: next(8) === 0 ? '- Bug fixes' : item(id) });
  const text = (rows: readonly { name: string; body: string }[]): string => log(...rows.map((r) => `## ${r.name}\n\n### Changed\n\n${r.body}\n\n`));
  let found = 0;
  const rounds = 1000;
  for (let round = 0; round < rounds; round++) {
    const parts = Array.from({ length: 2 + next(5) }, (_, i) => some(i));
    const now = [...parts];
    let fresh = 100;
    for (let k = 1 + next(5); k > 0; k--) {
      const i = next(now.length + 1);
      const row = now[i];
      const act = next(5);
      if (act === 0 || !row) now.splice(i, 0, some(fresh++));
      else if (act === 1) now.splice(i, 1);
      else if (act === 2) now[i] = { ...row, name: `1.${next(4)}` };
      else if (act === 3) now[i] = { ...row, body: `${row.body}\n${item(fresh++)}` };
      else now.splice(next(now.length), 0, now.splice(i, 1)[0]!);
    }
    const at = next(parts.length);
    const got = copied(text(parts), 2 + at * 2, text(now));
    if (got === undefined) continue;
    found++;
    assert.ok(got.includes(parts[at]!.body), `round ${round}: ${got}\n\nof ${text(parts)}\n\nnow ${text(now)}`);
  }
  assert.ok(found > rounds / 2, `found ${found} of ${rounds}`);
});
