import { followLines, linesOf } from '../../../../../apps/desktop/src/notes/anchor.ts';
const text = Array.from({ length: 120000 }, (_, i) => `line ${i} of the big file with some words in it`).join('\n') + '\n';
console.log('bytes', text.length);
const notes = Array.from({ length: 200 }, (_, i) => ({ l0: 1000 + i * 500, l1: 1001 + i * 500, key: `line ${1000 + i * 500} of the big file with some words in it`, text: 't' }));
let prev = linesOf(text);
for (let k = 0; k < 5; k++) {
  const edited = text.slice(0, 3000000) + 'x' + text.slice(3000000);
  const t0 = performance.now();
  const after = linesOf(edited);
  const t1 = performance.now();
  const out = followLines(notes, prev, after);
  const t2 = performance.now();
  console.log('linesOf ms', (t1 - t0).toFixed(1), 'followLines ms', (t2 - t1).toFixed(1));
  prev = after;
}
// reanchor path (before = null) with all keys missing
const gone = notes.map((n) => ({ ...n, key: 'missing ' + n.l0 }));
const t3 = performance.now(); followLines(gone, null, prev); console.log('reanchor 200 missing keys ms', (performance.now() - t3).toFixed(1));
