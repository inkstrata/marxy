// Pure check of followLines: delete a noted line, then undo (text back).
import { followLines } from '../../../../../apps/desktop/src/notes/anchor.ts';
const L = (s) => s.split('\n');
const t0 = L('# A\n\nOne.\n\nTwo.\n\nThree.\n\nFour.');
const t1 = L('# A\n\nOne.\n\nThree.\n\nFour.');
const show = (n) => n.map((x) => `${x.l0}-${x.l1}:${JSON.stringify(x.key)}`).join(' ');
let notes = [{ l0: 4, l1: 5, key: 'Two.', text: 'n' }];
console.log('start', show(notes));
notes = followLines(notes, t0, t1);
console.log('after delete', show(notes));
notes = followLines(notes, t1, t0);
console.log('after undo/restore', show(notes));
// reload path (no before): finds by key?
console.log('reanchor on restored text', show(followLines(notes, null, t0)));
