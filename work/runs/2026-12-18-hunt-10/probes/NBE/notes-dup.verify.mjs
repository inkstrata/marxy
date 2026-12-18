import { followLines, linesOf } from '../../../../../apps/desktop/src/notes/anchor.ts';
// three sections, A moved to the end; note on A's 2nd-line "- todo"
const before = linesOf('# A\n- todo\ntext a\n# B\n- todo\ntext b\n# C\n- todo\ntext c\n');
const after = linesOf('# B\n- todo\ntext b\n# C\n- todo\ntext c\n# A\n- todo\ntext a\n');
const r = followLines([{ l0: 1, l1: 3, key: '- todo', text: 'a' }], before, after).map((n) => [n.l0, n.l1]);
console.log('A note ->', JSON.stringify(r), 'expected [7,9]');
// unique-key control
const r2 = followLines([{ l0: 2, l1: 3, key: 'text a', text: 'a' }], before, after).map((n) => [n.l0, n.l1]);
console.log('control unique ->', JSON.stringify(r2), 'expected [8,9]');
