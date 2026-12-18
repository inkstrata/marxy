import { EditorState, Transaction } from '@codemirror/state';
import { lineEndingGuard } from '../../../../../apps/desktop/src/source/line-ending-guard.ts';
let seed = 99; const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
const parts = ['a', 'b', '\r\n', '\n', ' ', 'xy'];
const ins = ['', 'q', '\n', 'q\nr', '\n  ', 'é', '\n\n'];
let bad = 0;
for (let i = 0; i < 40000 && bad < 6; i++) {
  let t = ''; for (let k = rnd(8) + 1; k > 0; k--) t += parts[rnd(parts.length)];
  const st = EditorState.create({ doc: t, extensions: [lineEndingGuard(), EditorState.lineSeparator.of('\n')] });
  const from = rnd(t.length + 1), to = from + rnd(t.length - from + 1);
  const insert = ins[rnd(ins.length)];
  const tr = st.update({ changes: { from, to, insert }, userEvent: rnd(2) ? 'input.type' : 'delete.backward' });
  const out = tr.newDoc.toString();
  // lone CR (not followed by LF) can only be there if t had one
  const lone = /\r(?!\n)/.test(out) && !/\r(?!\n)/.test(t);
  const orphanLf = false;
  if (lone) { bad++; console.log('LONE CR', JSON.stringify(t), from, to, JSON.stringify(insert), JSON.stringify(out)); }
}
console.log('done', bad);
