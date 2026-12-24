import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { followLines, keepNote, linesOf, openNote, putNote, reanchor, sameSpot, type Note } from './anchor.ts';
import { pieceOf, piecesAsMarkdown, replyPieces } from '../tray/markdown.ts';

const note = (l0: number, l1: number, key: string, text = 'n'): Note => ({ l0, l1, key, text });

test('linesOf: every ending, no line for the final one', () => {
  assert.deepEqual(linesOf('a\r\nb\nc\rd\n'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(linesOf('a'), ['a']);
});

test('reanchor: a note stays on its line, follows it when lines are added or removed above, nearest first', () => {
  const lines = ['# T', '', 'para', '', 'end'];
  assert.deepEqual(reanchor([note(2, 3, 'para')], lines), [note(2, 3, 'para')]);
  const moved = reanchor([note(2, 4, 'para')], ['new', '', '# T', '', 'para', 'x', '', 'end']);
  assert.deepEqual([moved[0]!.l0, moved[0]!.l1], [4, 6]);
  const near = reanchor([note(5, 6, 'same')], ['same', '', '', '', '', '', 'same']);
  assert.equal(near[0]!.l0, 6, 'the nearer of two equal lines');
  const gone = reanchor([note(9, 10, 'nowhere')], ['a', 'b']);
  assert.deepEqual([gone[0]!.l0, gone[0]!.l1], [1, 2], 'a line that is gone: kept, clamped to the file');
});

test('reanchor: a note that cannot move is the same note, so nothing is written for it', () => {
  const notes = [note(9, 10, 'nowhere')];
  const once = reanchor(notes, ['a', 'b']);
  assert.equal(reanchor(once, ['a', 'b', 'c'])[0], once[0]);
});

test('followLines: a note follows edits by the lines added or removed, and takes its line’s new text when it is edited', () => {
  const before = ['# T', '', 'para', 'more', '', 'end'];
  const notes = [note(2, 4, 'para'), note(5, 6, 'end')];
  assert.equal(followLines(notes, before, before), notes, 'nothing moved: the same list');
  assert.equal(followLines(notes, before, ['# Title', '', 'para', 'more', '', 'end']), notes, 'an edit above: the same list');
  const edited = followLines(notes, before, ['# T', '', 'para, changed', 'more', '', 'end']);
  assert.deepEqual(edited[0], note(2, 4, 'para, changed'), 'the noted line edited: kept on it, key refreshed');
  assert.equal(edited[1], notes[1]);
  const added = followLines(notes, before, ['# T', 'new', 'para', '', 'para', 'more', '', 'end']);
  assert.deepEqual(added.map((n) => [n.l0, n.l1, n.key]), [[4, 6, 'para'], [7, 8, 'end']], 'lines added above, one a copy of the noted line: moved by two');
  const removed = followLines(notes, before, ['para', 'more', '', 'end']);
  assert.deepEqual(removed.map((n) => [n.l0, n.l1]), [[0, 2], [3, 4]], 'lines removed above');
  const inside = followLines([note(1, 4, 'b')], ['a', 'b', 'c', 'd', 'e'], ['a', 'b', 'x', 'y', 'c', 'd', 'e']);
  assert.deepEqual([inside[0]!.l0, inside[0]!.l1], [1, 6], 'lines added inside a part: its end follows');
  const gone = followLines([note(2, 3, 'c')], ['a', 'b', 'c', 'd'], ['a', 'b', 'd']);
  assert.deepEqual(gone[0], note(1, 2, 'c'), 'its line removed: on the line above, keeping its own key');
  const split = followLines([note(1, 2, 'one two')], ['a', 'one two', 'z'], ['a', 'one', 'two', 'z']);
  assert.deepEqual(split[0], note(1, 3, 'one'), 'its line split: from the first half, over both');
  const fresh = followLines([note(0, 1, 'b')], null, ['a', 'b']);
  assert.equal(fresh[0]!.l0, 1, 'no earlier text: found by its key');
});

test('putNote: one note per line, in order; an empty note is taken off', () => {
  let notes = putNote([], note(4, 5, 'b', 'second'));
  notes = putNote(notes, note(1, 2, 'a', 'first'));
  assert.deepEqual(notes.map((n) => n.text), ['first', 'second']);
  notes = putNote(notes, note(4, 5, 'b', 'changed'));
  assert.deepEqual(notes.map((n) => n.text), ['first', 'changed']);
  assert.deepEqual(putNote(notes, note(1, 2, 'a', '  ')).map((n) => n.text), ['changed']);
});

test('a reply quotes the opening of each part with path:lines, then the note', () => {
  const text = 'one\ntwo\nthree\nfour\nfive\nsix\nseven\n';
  const pieces = replyPieces('/r/a.md', text, [note(0, 1, 'one', 'Check this'), note(1, 7, 'two', 'Too long')]);
  assert.equal(pieces[1]!.text, 'two\nthree\nfour\nfive\n[… 2 more lines]');
  assert.equal(
    piecesAsMarkdown(pieces),
    '> one\n\n— `/r/a.md:1`\n\nCheck this\n\n> two\n> three\n> four\n> five\n> [… 2 more lines]\n\n— `/r/a.md:2-7`\n\nToo long\n',
  );
});

test('a reply sets a note by address under its address, not as line 1, and quotes the lines of a lines-only address', () => {
  const text = 'one\ntwo\nthree\n';
  const cell: Note = { l0: 0, l1: 0, key: '', text: 'Odd total', address: '#Summary!F5' };
  const span: Note = { l0: 0, l1: 0, key: '', text: 'These two', address: ':2–3' };
  const pieces = replyPieces('/r/a.xlsx', text, [cell, span]);
  assert.equal(piecesAsMarkdown(pieces), '— `/r/a.xlsx#Summary!F5`\n\nOdd total\n\n> two\n> three\n\n— `/r/a.xlsx:2-3`\n\nThese two\n');
});

test('a tray piece is the exact bytes of the part and its lines', () => {
  const bytes = new TextEncoder().encode('# A\r\n\r\npara\r\nmore\r\n');
  const p = pieceOf('/r/a.md', bytes, 7, 17);
  assert.deepEqual(p, { path: '/r/a.md', first: 3, last: 4, text: 'para\r\nmore', note: '' });
});

test('followLines: deleting two noted lines keeps both notes, each with its own key, and an undo takes them back', () => {
  const t0 = ['# A', '', '- a', '- b', '- c', '- d', '- e'];
  const t1 = ['# A', '', '- a', '- b', '- e'];
  const notes = [note(3, 4, '- b', 'on b'), note(4, 5, '- c', 'on c'), note(5, 6, '- d', 'on d')];
  const gone = followLines(notes, t0, t1);
  assert.deepEqual(gone.map((n) => [n.l0, n.key, n.text]), [[3, '- b', 'on b'], [3, '- c', 'on c'], [3, '- d', 'on d']]);
  assert.equal(gone.filter((n) => sameSpot(n, gone[1]!)).length, 1, 'stacked notes are not one spot');
  assert.deepEqual(followLines(gone, t1, t0).map((n) => [n.l0, n.l1, n.key]), [[3, 4, '- b'], [4, 5, '- c'], [5, 6, '- d']], 'undo: back on their lines');
  assert.deepEqual(followLines(gone, null, t0).map((n) => [n.l0, n.key]), [[3, '- b'], [4, '- c'], [5, '- d']], 'a reload finds them by key');
});

test('followLines: a same-length reorder moves a note with its line instead of rekeying it onto other text', () => {
  const swapped = followLines([note(2, 3, 'b'), note(3, 4, 'c')], ['a', 'x', 'b', 'c', 'z'], ['a', 'x', 'c', 'b', 'z']);
  assert.deepEqual(swapped.map((n) => [n.l0, n.key]), [[3, 'b'], [2, 'c']]);
  const edited = followLines([note(1, 2, 'x')], ['a', 'x', 'b'], ['a', 'y', 'b']);
  assert.deepEqual(edited[0], note(1, 2, 'y'), 'a line edited in place still takes its new text');
});

test('followLines: a reorder keeps each moved note on its own lines, whatever sits at the end of the change', () => {
  const swap = followLines([note(1, 2, 'a'), note(2, 3, 'b')], ['p', 'a', 'b', 'q'], ['p', 'b', 'a', 'q']);
  assert.deepEqual(swap.map((n) => [n.l0, n.l1]), [[2, 3], [1, 2]], 'a two-line swap');
  const before = ['# One', 'x', '# Two', 'y', 'z'];
  const moved = followLines([note(2, 5, '# Two')], before, ['# Two', 'y', 'z', '# One', 'x']);
  assert.deepEqual([moved[0]!.l0, moved[0]!.l1], [0, 3], 'a section move');
  const last = followLines([note(3, 4, 'd')], ['a', 'b', 'c', 'd'], ['d', 'a', 'b', 'c']);
  assert.deepEqual([last[0]!.l0, last[0]!.l1], [0, 1], 'the last line moved up');
});

test('followLines: undoing the delete of two identical noted lines puts each note on its own line', () => {
  const t0 = ['x', '}', '}', 'y'];
  const gone = followLines([note(1, 2, '}', 'one'), note(2, 3, '}', 'two')], t0, ['x', 'y']);
  const back = followLines(gone, ['x', 'y'], t0);
  assert.deepEqual(back.map((n) => [n.l0, n.text]), [[1, 'one'], [2, 'two']]);
});

test('putNote: writing one of several notes stacked on a line leaves the others', () => {
  const a = note(3, 4, 'b', 'one');
  const b = note(3, 4, 'c', 'two');
  const c = note(3, 4, 'd', 'three');
  assert.deepEqual(putNote([a, b, c], { ...b, text: 'two, changed' }).map((n) => n.text).sort(), ['one', 'three', 'two, changed']);
  assert.deepEqual(putNote([a, b, c], { ...b, text: '' }).map((n) => n.text).sort(), ['one', 'three']);
});

/** What the margin does for a click on `n` and a keep: that note, and only it, takes the new text. */
const editOne = (notes: readonly Note[], n: Note, text: string): Note[] => putNote(notes, { ...n, text }, n);

test('putNote: editing one of two notes that share a first line and key keeps the other', () => {
  // Two noted lines with the same text deleted: both wait on the line above with one key.
  const p1 = followLines([note(1, 2, '}', 'first'), note(2, 3, '}', 'second')], ['a', '}', '}', 'z'], ['a', 'z']);
  assert.deepEqual(p1.map((n) => [n.l0, n.key]), [[0, '}'], [0, '}']], 'both stand on one spot');
  assert.deepEqual(editOne(p1, p1[1]!, 'second, changed').map((n) => n.text), ['first', 'second, changed'], 'deleted twin lines');
  assert.deepEqual(editOne(p1, p1[0]!, '').map((n) => n.text), ['second'], 'emptying one takes off only it');
  // Two noted lines selected and one line typed over them.
  const p2 = followLines([note(1, 2, 'b', 'on b'), note(2, 3, 'c', 'on c')], ['a', 'b', 'c', 'd'], ['a', 'z', 'd']);
  assert.equal(p2.length, 2);
  assert.deepEqual(editOne(p2, p2[1]!, 'on c, changed').map((n) => n.text).sort(), ['on b', 'on c, changed'], 'typed over');
  // One of two adjacent identical noted lines deleted.
  const p3 = followLines([note(1, 2, 'b', 'one'), note(2, 3, 'b', 'two')], ['a', 'b', 'b'], ['a', 'b']);
  assert.deepEqual(editOne(p3, p3[0]!, 'one, changed').map((n) => n.text).sort(), ['one, changed', 'two'], 'adjacent twins');
  assert.deepEqual(editOne(p3, p3[1]!, 'two, changed').map((n) => n.text).sort(), ['one', 'two, changed']);
});

test('followLines: a note on a deleted blank line does not jump to a blank line typed far below', () => {
  const gone = followLines([note(2, 3, '', 'on blank')], ['a', 'b', '', 'c'], ['a', 'b', 'c']);
  assert.equal(gone[0]!.l0, 1);
  const later = followLines(gone, ['a', 'b', 'c', 'd', 'e'], ['a', 'b', 'c', '', 'd', 'e']);
  assert.equal(later[0]!.l0, 1, 'it stays where it waits');
});

test('followLines fuzz: over delete, undo and reorder no note is lost, merged or rekeyed onto other text', () => {
  let seed = 12345;
  const rnd = (n: number): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
  const runs = 3000;
  let steps = 0;
  let orphaned = 0;
  for (let run = 0; run < runs; run++) {
    const size = 4 + rnd(10);
    // Every third run repeats line texts, so twins occur; a note may span two lines.
    const twins = run % 3 === 0;
    const start = Array.from({ length: size }, (_, i) => (twins ? `line ${i % 3}` : `line ${i}`));
    let text = start.slice();
    let notes: readonly Note[] = start.flatMap((k, i) => (rnd(2) === 0 ? [note(i, i + 1 + (i + 1 < size && rnd(4) === 0 ? 1 : 0), k, `n${i}`)] : []));
    const total = notes.length;
    const history: string[][] = [];
    for (let step = 0; step < 6; step++) {
      const prev = text.slice();
      let kind = rnd(3);
      if (kind === 1 && history.length === 0) kind = 2;
      if (kind === 0 && text.length > 2) {
        const at = rnd(text.length - 1);
        text.splice(at, 1 + rnd(Math.min(3, text.length - at - 1)));
      } else if (kind === 1) {
        text = history.pop()!;
      } else {
        const i = rnd(text.length);
        const j = rnd(text.length);
        [text[i], text[j]] = [text[j]!, text[i]!];
      }
      if (kind !== 1) history.push(prev);
      notes = followLines(notes, prev, text);
      steps++;
      assert.equal(notes.length, total, 'no note is lost');
      for (const n of notes) {
        assert.ok(n.l0 >= 0 && n.l1 > n.l0 && n.l1 <= text.length, 'in range');
        const own = twins ? `line ${Number(n.text.slice(1)) % 3}` : `line ${n.text.slice(1)}`;
        assert.ok(/^n\d+$/.test(n.text) && n.key === own, 'key is its own original line, never another line');
        if (text[n.l0] !== n.key) orphaned++;
        else assert.equal(text[n.l0], n.key);
      }
      assert.equal(new Set(notes.map((n) => n.text)).size, total, 'none merged');
      if (notes.length > 1 && twins) {
        // The margin edits one note by identity: editing any leaves the rest.
        const pick = notes[rnd(notes.length)]!;
        assert.equal(editOne(notes, pick, 'edited').length, total, 'an edit of one keeps the others');
      }
    }
    // Everything undone: each note is on its first line again.
    while (history.length > 0) {
      const prev = text;
      text = history.pop()!;
      notes = followLines(notes, prev, text);
    }
    // With repeated texts a key can mean several lines, so only distinct lines promise the exact way back.
    if (!twins) for (const n of notes) assert.equal(n.l0, Number(n.text.slice(1)), 'all undone: each note back where it began');
  }
  assert.ok(steps === runs * 6 && orphaned > 0, 'the fuzz grew: it ran every step and met deleted lines');
});

test('two notes on one line: a click opens the one clicked and finishing replaces only it', () => {
  const a = note(2, 3, 'x', 'first');
  const b = note(2, 3, 'x', 'second');
  const kept = [a, b];
  const opened = openNote(kept, b);
  assert.equal(opened.note, b);
  assert.ok(opened.held);
  const after = keepNote(kept, opened.note, opened.held, ' changed ');
  assert.deepEqual(after.map((n) => n.text).sort(), ['changed', 'first']);
  assert.ok(after.includes(a), 'the other note is the same one');
  // Emptied: only the opened note goes.
  assert.deepEqual(keepNote(kept, a, true, '  ').map((n) => n.text), ['second']);
  // A new note at a spot finds the stored one there; a free spot stays new.
  const fresh = note(2, 3, 'x', '');
  assert.equal(openNote([a], fresh).note, a);
  assert.equal(openNote([a], note(5, 6, 'y', '')).held, false);
});

test('followLines: a note on a line a section repeats follows its own section through a move, not the nearest twin', () => {
  const section = (name: string) => [`## ${name}`, '', '```', 'code', '```', ''];
  const before = [...section('A'), ...section('B'), ...section('C').slice(0, 5)];
  // A moves down past B, then down past C (which ends the file with no blank line).
  const afterB = [...section('B'), ...section('A'), ...section('C').slice(0, 5)];
  const onFence = note(4, 5, '```');
  const secondFenceOfA = note(2, 3, '```', 'a2');
  const once = followLines([secondFenceOfA, onFence], before, afterB);
  assert.deepEqual(once.map((n) => [n.text, n.l0]), [['a2', 8], ['n', 10]], 'the fences of A, now after B');
  const afterC = [...section('B'), ...section('C').slice(0, 5), '', ...section('A').slice(0, 5)];
  const twice = followLines(once, afterB, afterC);
  const fences = afterC.map((l, i) => (l === '```' ? i : -1)).filter((i) => i >= 0);
  assert.deepEqual(twice.map((n) => n.l0), [fences[4], fences[5]], 'A is last: its fences, not C\u2019s or B\u2019s');
  assert.equal(afterC[twice[0]!.l0], '```');
  // Moved back, each note is where it started.
  assert.deepEqual(followLines(twice, afterC, afterB).map((n) => n.l0), [8, 10]);
});
