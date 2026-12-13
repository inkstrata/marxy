import { followLines, linesOf } from '../../../../../apps/desktop/src/notes/anchor.ts';
let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const words = ['a', 'b', '', 'c', '---', 'x y'];
const bad = {}; const sample = {};
const rec = (k, info) => { bad[k] = (bad[k] ?? 0) + 1; sample[k] ??= info; };
for (let it = 0; it < 20000; it++) {
  const n = 3 + rnd(12);
  const before = Array.from({ length: n }, () => words[rnd(words.length)] + (rnd(3) === 0 ? rnd(5) : ''));
  const l0 = rnd(n); const l1 = Math.min(n, l0 + 1 + rnd(3));
  const note = { l0, l1, key: before[l0], text: 't' };
  const after = before.slice();
  const at = rnd(n + 1), del = rnd(Math.min(4, n - at + 1)), ins = Array.from({ length: rnd(4) }, () => words[rnd(words.length)] + rnd(9));
  after.splice(at, del, ...ins);
  if (after.length === 0) after.push('');
  const [out] = followLines([note], before, after);
  if (out.l0 < 0 || out.l1 <= out.l0 || out.l1 > after.length) rec('range', { before, after, note, out });
  if (out.key !== (after[out.l0] ?? '')) rec('key', { before, after, note, out });
  // pure insertion strictly above, no deletion: the note must follow by exactly ins.length
  if (del === 0 && ins.length > 0 && at <= l0 && out.l0 !== l0 + ins.length && !(at === l0 && false)) rec('insertAbove', { before, after, note, out, at });
  // pure deletion strictly below the note's lines: unmoved
  if (ins.length === 0 && del > 0 && at >= l1 && out.l0 !== l0) rec('deleteBelow', { before, after, note, out });
  // a line deleted that isn't the note's, above: shifts by del
  if (ins.length === 0 && del > 0 && at + del <= l0 && out.l0 !== l0 - del) rec('deleteAbove', { before, after, note, out, at, del });
}
console.log(bad); for (const k in sample) console.log(k, JSON.stringify(sample[k]));
