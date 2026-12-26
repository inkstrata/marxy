// A place found again in a file changed while it was away: by its own line, by its neighbours, by its heading.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { findPlace, PLACE_MARK_MAX, placeMark } from './found-again.ts';

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);
const byteOf = (text: string, needle: string): number => {
  const at = text.indexOf(needle);
  assert.ok(at >= 0, `"${needle}" is in the text`);
  return bytesOf(text.slice(0, at)).length;
};
/** The headings `at` is under, the nearest first, from the lines alone. */
const headingsOver = (text: string, at: number): number[] => {
  const over: number[] = [];
  let depth = 7;
  const lines = [...text.matchAll(/^(#+) .*$/gm)].map((m) => ({ at: byteOf2(text, m.index), level: m[1]!.length }));
  for (const h of lines.reverse()) if (h.at <= at && h.level < depth) (over.push(h.at), (depth = h.level));
  return over;
};
const byteOf2 = (text: string, index: number): number => bytesOf(text.slice(0, index)).length;

/** The text the place found in `after` stands at, for a reader left at `needle` in `before`. */
function back(before: string, needle: string, after: string): { text: string; fraction: number } | null {
  const at = byteOf(before, needle);
  const mark = placeMark(bytesOf(before), at, headingsOver(before, at));
  assert.ok(mark !== undefined && mark.length <= PLACE_MARK_MAX, `a mark within its length: ${mark}`);
  const found = findPlace(bytesOf(after), { byteOffset: at, fraction: 0.25 }, mark);
  return found && { text: new TextDecoder().decode(bytesOf(after).subarray(found.byteOffset)).split('\n')[0]!, fraction: found.fraction };
}

const para = (n: number): string => `Paragraph ${n} says what the paragraph before it did not, é and all, and goes on for a while.`;
const doc = Array.from({ length: 200 }, (_, n) => (n % 20 === 0 ? `## Part ${n / 20}` : para(n))).join('\n\n') + '\n';
const tall = 'Something new was written here by another program. '.repeat(30) + '\n\n';
const insert = (text: string, before: string, what = tall): string => text.replace(before, what + before);

test('the same bytes, and bytes changed below, above or on both sides, give the same block at the same fraction', () => {
  const kept = { text: para(131), fraction: 0.25 };
  assert.deepEqual(back(doc, para(131), doc), kept);
  assert.deepEqual(back(doc, para(131), insert(doc, para(150))), kept, 'below');
  assert.deepEqual(back(doc, para(131), insert(doc, para(5))), kept, 'above');
  assert.deepEqual(back(doc, para(131), insert(insert(doc, para(5)), para(150))), kept, 'both');
  assert.deepEqual(back(doc, para(131), insert(doc, para(131))), kept, 'just above it');
  assert.deepEqual(back(doc, para(131), insert(doc, para(132))), kept, 'just below it');
  assert.deepEqual(back(doc, para(131), doc.replace(para(3) + '\n\n', '')), kept, 'taken out above');
  assert.deepEqual(back(doc, para(131), insert(doc, para(130)).replace(para(132), 'New.')), kept, 'by its own line alone');
});

test('a file cut shorter than the byte still has the block', () => {
  const from = byteOf2(doc, doc.indexOf('## Part 6'));
  const short = new TextDecoder().decode(bytesOf(doc).subarray(from));
  assert.ok(bytesOf(short).length < byteOf(doc, para(131)));
  assert.deepEqual(back(doc, para(131), short), { text: para(131), fraction: 0.25 });
});

test('a block edited where it stands is the one between its neighbours', () => {
  const edited = `${para(131)} And more was said.`;
  assert.deepEqual(back(doc, para(131), doc.replace(para(131), edited)), { text: edited, fraction: 0.25 });
  assert.deepEqual(back(doc, para(131), insert(doc.replace(para(131), edited), para(5))), { text: edited, fraction: 0.25 }, 'with more above');
  const first = doc.replace(para(121), `Now ${para(121)}`);
  assert.deepEqual(back(doc, para(121), insert(first, para(5))), { text: `Now ${para(121)}`, fraction: 0.25 }, 'under a short heading');
});

test('a block that is gone gives the start of its heading, wherever that went; with that gone too, nothing', () => {
  const gone = doc.replace(para(131) + '\n\n', '');
  assert.deepEqual(back(doc, para(131), gone), { text: '## Part 6', fraction: 0 });
  assert.deepEqual(back(doc, para(131), insert(gone, para(5))), { text: '## Part 6', fraction: 0 });
  assert.equal(back(doc, para(131), gone.replace('## Part 6\n\n', '')), null);
});

test('of two headings of one name, the one under its own parent', () => {
  const release = (v: string): string => `## ${v}\n\n### Added\n\nThe ${v} additions, told in a sentence of their own.\n\n### Fixed\n\nThe ${v} repairs, told in a sentence of their own.\n\nThe last word on ${v}, in a sentence of its own.\n\n`;
  const log = `# Changes\n\n${['1.4', '1.3', '1.2', '1.1'].map(release).join('')}`;
  const next = log.replace('## 1.4', release('1.5') + '## 1.4').replace('The 1.2 repairs, told in a sentence of their own.\n\n', '');
  const at = byteOf(log, 'The 1.2 repairs');
  const found = findPlace(bytesOf(next), { byteOffset: at, fraction: 0.5 }, placeMark(bytesOf(log), at, headingsOver(log, at))!);
  const section = next.indexOf('### Fixed', next.indexOf('## 1.2'));
  assert.deepEqual(found, { byteOffset: byteOf2(next, section), fraction: 0 });
});

test('like parts: a day put above, or below, does not take the place to another day', () => {
  const day = (d: string): string => `## ${d}\n\n- [ ] mail\n- [ ] review\n- [ ] notes\n\n`;
  const days = ['Friday', 'Thursday', 'Wednesday'].map(day).join('');
  const at = byteOf2(days, days.indexOf('- [ ] review', days.indexOf('## Thursday')));
  const mark = placeMark(bytesOf(days), at, headingsOver(days, at))!;
  const inDay = (text: string): string => {
    const found = findPlace(bytesOf(text), { byteOffset: at, fraction: 0 }, mark)!;
    assert.ok(text.slice(found.byteOffset).startsWith('- [ ] review'), 'the same line');
    return [...text.slice(0, found.byteOffset).matchAll(/## (\w+)/g)].at(-1)![1]!;
  };
  // As long as the day above it, so the byte alone names the same words of another day.
  assert.equal(inDay(day('Saturday') + days), 'Thursday');
  assert.equal(inDay(day('Thursday').replace('Thursday', 'Holiday!') + days), 'Thursday');
  assert.equal(inDay(days + day('Tuesday')), 'Thursday');
});

/** The part of `after` a reader left at `at` in `before` comes to: the last heading above it, and the line itself. */
function partOf(before: string, at: number, after: string): [string, string] {
  const byte = byteOf2(before, at);
  const found = findPlace(bytesOf(after), { byteOffset: byte, fraction: 0 }, placeMark(bytesOf(before), byte, headingsOver(before, byte))!);
  assert.ok(found);
  const text = new TextDecoder().decode(bytesOf(after).subarray(0, found.byteOffset));
  const rest = after.slice(text.length).split('\n')[0]!;
  return [[...`${text}${rest}`.matchAll(/^## (.*)$/gm)].at(-1)?.[1] ?? '', rest];
}

test('like parts: one put on top and one dropped at the end, as long as the rest, leave the place in its own part', () => {
  const day = (d: string): string => `## ${d}\n\n- [ ] mail\n- [ ] review\n- [ ] notes\n\n`;
  const days = ['Friday', 'Monday', 'Sunday'].map(day).join('');
  const at = days.indexOf('- [ ] review');
  const next = `${day('Sunday')}${day('Friday')}${day('Monday')}## Rest\n\nNo.\n`;
  assert.deepEqual(partOf(days, at, next), ['Friday', '- [ ] review']);
  assert.deepEqual(partOf(days, at, next.replace(day('Friday'), day('Friday').replace('- [ ] review', '- [x] review'))), ['Friday', '- [x] review'], 'ticked');
  assert.deepEqual(partOf(days, at, next.replace(day('Friday'), day('Friday').replace('- [ ] mail', '- [x] mail'))), ['Friday', '- [ ] review'], 'the task above it ticked');
  assert.deepEqual(partOf(days, at, next.replace(day('Friday'), day('Friday').replace('- [ ] review\n', ''))), ['Friday', '## Friday'], 'taken out');
  // The day itself is gone: the same words, no further off than the place was.
  assert.equal(partOf(days, at, next.replace(day('Friday'), ''))[1], '- [ ] review');

  const run = (n: number): string => `## Run ${n}\n\n### Result\n\nThe build passed on every machine it was tried on.\n\n`;
  const runs = (from: number, to: number): string => `# Log\n\n${Array.from({ length: from - to + 1 }, (_, i) => run(from - i)).join('')}`;
  const log = runs(105, 101);
  const left = log.indexOf('The build', log.indexOf('## Run 103'));
  assert.equal(partOf(log, left, runs(106, 102))[0], 'Run 103');
  assert.equal(partOf(log, left, `${runs(106, 102)}The end.\n`)[0], 'Run 103');
  const failed = runs(106, 102).replace(run(103), run(103).replace(/The build.*\n\n/, ''));
  assert.deepEqual(partOf(log, left, failed), ['Run 103', '### Result'], 'its result taken out');
  assert.equal(partOf(log, left, runs(106, 102).replace(run(103), ''))[1], 'The build passed on every machine it was tried on.', 'the run itself gone');
});

test('like parts: a change in the place\'s own part and a part added below leave the place in its own', () => {
  const day = (d: string): string => `## ${d}\n\n- [ ] mail\n- [ ] review\n- [ ] notes\n\n`;
  const days = ['Friday', 'Monday', 'Sunday'].map(day).join('');
  const at = days.indexOf('- [ ] review');
  for (const [was, now] of [['- [ ] review', '- [x] review'], ['- [ ] mail', '- [x] mail'], ['- [ ] review', '- [ ] rewrit'], ['- [ ] review\n', '']] as const) {
    assert.equal(partOf(days, at, days.replace(was, now) + day('Sunday').replace('Sunday', 'Friyay'))[0], 'Friday', now);
  }
  // A comment in a block of code is no heading.
  const host = (h: string): string => `## Host ${h}\n\n\`\`\`sh\n# set up\nsudo apt-get install the-things-it-needs\nrestart\n\`\`\`\n\nIt answers on port 80 once that is done.\n\n`;
  const hosts = ['A', 'B', 'C'].map(host).join('');
  const line = 'It answers on port 80 once that is done.';
  const inB = hosts.indexOf(line, hosts.indexOf('## Host B'));
  const more = hosts.replace(host('B'), host('B').replace('restart\n', 'restart\nrestart again\n')) + host('D');
  assert.deepEqual(partOf(hosts, inB, more), ['Host B', line]);
});

test('three levels: a release alike put on top leaves the place in its own release', () => {
  const release = (v: string): string => `# ${v}\n\n## Client\n\n### Fixed\n\n- The window opens where it was closed.\n\n## Server\n\n### Fixed\n\n- The window opens where it was closed.\n\n`;
  const all = ['v3', 'v2', 'v1'].map(release).join('');
  const left = (part: string): number => all.indexOf('- The window', all.indexOf(part, all.indexOf('# v2')));
  const cameTo = (at: number, after: string): string => {
    const found = findPlace(bytesOf(after), { byteOffset: at, fraction: 0 }, placeMark(bytesOf(all), at, headingsOver(all, at))!)!;
    const over = headingsOver(after, found.byteOffset).map((h) => after.slice(h).split('\n')[0]!);
    return `${over.reverse().join(' ')} | ${after.slice(found.byteOffset).split('\n')[0]!}`;
  };
  for (const part of ['## Client', '## Server']) {
    const own = `# v2 ${part} ### Fixed | - The window opens where it was closed.`;
    assert.equal(cameTo(left(part), release('v4') + all), own, 'as long as the others');
    assert.equal(cameTo(left(part), `${release('v4')}A word on it.\n\n${all}`), own, 'longer');
    assert.equal(cameTo(left(part), release('v4') + all.replace(release('v1'), '')), own, 'and the oldest dropped');
  }
});

test('like parts under a title that changed: the headings nearer the place still say which part is its own', () => {
  const line = 'The window opens where it was closed.';
  const release = (v: string): string => `## ${v}\n\n### Fixed\n\n${line}\n\n`;
  const page = (title: string, ...parts: string[]): string => `# Status ${title}\n\n${parts.join('')}`;
  const before = page('01', release('v3'), release('v2'), release('v1'));
  const left = before.indexOf(line, before.indexOf('## v2'));
  const without = release('v2').replace(`${line}\n\n`, '');
  assert.deepEqual(partOf(before, left, page('02', release('v4'), release('v3'), without, release('v1'))), ['v2', '### Fixed'], 'its line taken out');
  const more = release('v2').replace(line, `More of it.\n\n${line}`);
  assert.deepEqual(partOf(before, left, page('02', release('v3'), more, release('v1'), release('v0'))), ['v2', line], 'a line put above it');
  // With the title as it was, a release alike in another file part of the same names is not the place's.
  const twice = `${page('01', release('v2'))}${page('02', release('v2'))}`;
  const second = twice.lastIndexOf(line);
  assert.equal(headingsOver(twice, byteOf2(twice, second)).length, 3);
  const at = byteOf2(twice, second);
  const after = `${page('03', release('v2'))}${page('01', more)}${page('02', more)}`;
  const found = findPlace(bytesOf(after), { byteOffset: at, fraction: 0 }, placeMark(bytesOf(twice), at, headingsOver(twice, at))!)!;
  assert.equal(found.byteOffset, byteOf2(after, after.lastIndexOf(line)));
});

test('what only looks like a fence hides no heading after it', () => {
  const parts = ['One', 'Two', 'Three'].map((n) => `## ${n}\n\nWhat ${n} has to say is said here, once.\n\n`);
  for (const no of ['```ls -la``` lists the files in it.', '    ```', '\t```']) {
    const before = `${no}\n\n${parts.join('')}`;
    const after = `${no}\n\nNew words on top of it all.\n\n${parts.join('').replace('What Two has to say is said here, once.\n\n', '')}`;
    assert.deepEqual(back(before, 'What Two', after), { text: '## Two', fraction: 0 }, no);
  }
});

test('like parts under headings with a rule below them', () => {
  const day = (d: string): string => `${d}\n${'-'.repeat(d.length)}\n\n- [ ] mail\n- [ ] review\n- [ ] notes\n\n`;
  const days = ['Friday', 'Monday', 'Sunday'].map(day).join('');
  const at = days.indexOf('- [ ] review');
  const after = days.replace('- [ ] review', '- [x] review') + day('Friyay');
  const found = findPlace(bytesOf(after), { byteOffset: at, fraction: 0 }, placeMark(bytesOf(days), at, [0])!)!;
  assert.equal(found.byteOffset, at);
});

test('a rule under a list, a quote or a table is no heading', () => {
  const line = 'The window opens where it was closed.';
  for (const above of ['- one\n- two', '> said so', '1. one', '| a |\n| b |', '- one\n  more of it', '- one\nand more', '***', '<br>']) {
    const release = (v: string): string => `# ${v}\n\n${above}\n---\n\n${line}\n\n`;
    const before = ['v3', 'v2', 'v1'].map(release).join('');
    const left = before.indexOf(line, before.indexOf('# v2'));
    const own = release('v2').replace(line, `More of it.\n\n${line}`);
    const after = `${release('v3')}${own}${release('v1')}${release('v0')}`;
    const byte = byteOf2(before, left);
    const found = findPlace(bytesOf(after), { byteOffset: byte, fraction: 0 }, placeMark(bytesOf(before), byte, headingsOver(before, byte))!)!;
    assert.equal(found.byteOffset, byteOf2(after, after.indexOf(line, after.indexOf('# v2'))), above);
  }
  const release = (v: string): string => `## ${v}\n\n- released to everyone\n---\n\n### Fixed\n\n${line}\n\n`;
  const before = ['v3', 'v2', 'v1'].map(release).join('');
  const left = before.indexOf(line, before.indexOf('## v2'));
  const without = release('v2').replace(`${line}\n\n`, '');
  assert.deepEqual(partOf(before, left, `${release('v4')}${release('v3')}${without}${release('v1')}`), ['v2', '### Fixed']);
});

test('a paragraph moved to another part is followed there', () => {
  assert.deepEqual(back(doc, para(131), insert(doc.replace(`${para(131)}\n\n`, ''), para(170), `${para(131)}\n\n`)), { text: para(131), fraction: 0.25 });
});

test('a line of a few characters has no number, and the place on it is found by its neighbours', () => {
  const pins = `${para(1)}\n\n4711\n\n${para(2)}\n`;
  const at = byteOf(pins, '4711');
  const mark = placeMark(bytesOf(pins), at)!;
  assert.equal(mark, placeMark(bytesOf(pins.replace('4711', '1234')), at), 'the mark says nothing of which');
  assert.equal(findPlace(bytesOf(`${tall}${pins}${tall}`), { byteOffset: at, fraction: 0 }, mark)!.byteOffset, bytesOf(tall).length + at);
});

test('line endings, indents and trailing blanks changed all over leave the place', () => {
  const crlf = doc.replaceAll('\n', '\r\n');
  assert.deepEqual(back(doc, para(131), crlf), { text: `${para(131)}\r`, fraction: 0.25 });
  assert.deepEqual(back(crlf, para(131), doc), { text: para(131), fraction: 0.25 });
  assert.deepEqual(back(doc, para(131), doc.replaceAll(/^P/gm, '  P').replaceAll('\n\n', '  \n\n')), { text: `${para(131)}  `, fraction: 0.25 });
});

test('a place inside its line, on a blank line and on the last line comes back there', () => {
  const list = `# List\n\n${Array.from({ length: 30 }, (_, n) => `> - item ${n} of the list, quoted`).join('\n')}\n\nThe end, with no line after it.`;
  assert.equal(back(list, '- item 12 ', insert(list, '> - item 3 '))!.text, '- item 12 of the list, quoted');
  const at = byteOf(list, '\nThe end');
  const longer = list.replace('# List', '# A longer list');
  assert.equal(findPlace(bytesOf(longer), { byteOffset: at, fraction: 0 }, placeMark(bytesOf(list), at)!)!.byteOffset, byteOf(longer, '\nThe end'));
  assert.equal(back(list, 'The end', insert(list, '# List'))!.text, 'The end, with no line after it.');
});

test('a short line alone is not taken for the place', () => {
  const code = 'one {\n  a();\n}\n\ntwo {\n  b();\n}\n';
  const at = byteOf(code, '}\n\ntwo');
  assert.equal(findPlace(bytesOf('three {\n  c();\n}\nfour();\n'), { byteOffset: at, fraction: 0 }, placeMark(bytesOf(code), at)!), null);
});

test('what is no mark finds nothing, and one long line has none', () => {
  const place = { byteOffset: 4, fraction: 0 };
  for (const no of ['', '1', '2.1.1.1.1.1', '1.1.1.1.1.1.1', '1.x!.1', '1.1.1.1.1.1.1.1.1.1.1', `1.${'z'.repeat(PLACE_MARK_MAX)}`, '1..1.1.1.1']) assert.equal(findPlace(bytesOf(doc), place, no), null, no);
  assert.equal(placeMark(bytesOf('x'.repeat(200_000)), 150_000), undefined);
  assert.equal(placeMark(new Uint8Array(0), 0), undefined);
});

test('a mark holds no text of the file', () => {
  assert.match(placeMark(bytesOf(doc), byteOf(doc, para(131)), [0])!, /^1(\.-?[0-9a-z]{1,8}){7}$/);
});

test('a 5 MB file is read a part at a time: a block that went further than the reach is not looked for', () => {
  const big = Array.from({ length: 50_000 }, (_, n) => para(n)).join('\n\n');
  const bytes = bytesOf(big);
  assert.ok(bytes.length > 4_500_000);
  const at = byteOf(big, para(25_000));
  const mark = placeMark(bytes, at)!;
  const moved = (to: number): Uint8Array => bytesOf(big.replace(`${para(25_000)}\n\n`, '').replace(para(to), `${para(25_000)}\n\n${para(to)}`));
  assert.notEqual(findPlace(moved(30_000), { byteOffset: at, fraction: 0 }, mark), null, 'half a megabyte on');
  assert.equal(findPlace(moved(49_000), { byteOffset: at, fraction: 0 }, mark), null, 'two megabytes on');
});
