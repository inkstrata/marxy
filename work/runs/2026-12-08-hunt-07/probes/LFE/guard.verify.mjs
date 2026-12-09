import { EditorState } from 'file:///D:/Dev/marxy-wt/hunt-07/apps/desktop/node_modules/@codemirror/state/dist/index.js';
import { lineEndingGuard } from '/d:/Dev/marxy-wt/hunt-07/apps/desktop/src/source/line-ending-guard.ts';
const mk = (s) => EditorState.create({ doc: s, extensions: [EditorState.lineSeparator.of('\n'), lineEndingGuard()] });
const show = (s) => JSON.stringify(s);
for (const [s, at, ev] of [['b\r\nx\r\na\n', 2, 'input.drop'], ['b\r\nx\r\na\n', 2, 'input.type'], ['b\r\nx\r\na\n', 2, 'input.paste'], ['b\r\nx\r\na\n', 1, 'input.type']]) {
  const out = mk(s).update({ changes: { from: at, insert: 'X' }, userEvent: ev }).state.doc.toString();
  const plain = EditorState.create({ doc: s, extensions: [EditorState.lineSeparator.of('\n')] }).update({ changes: { from: at, insert: 'X' } }).state.doc.toString();
  console.log(ev, 'at', at, 'in', show(s), 'guarded', show(out), 'unguarded', show(plain));
}
// typing path: where does the caret go when the reader clicks at line end and types
const st = mk('b\r\nx\r\na\n');
const moved = st.update({ selection: { anchor: 2 }, userEvent: 'select.pointer' });
console.log('caret after click at line end:', moved.state.selection.main.head, '(2 = after CR, 1 = before CR)');
const typed = moved.state.update({ changes: { from: moved.state.selection.main.head, insert: 'X' }, userEvent: 'input.type' }).state.doc.toString();
console.log('typed after click', show(typed));
