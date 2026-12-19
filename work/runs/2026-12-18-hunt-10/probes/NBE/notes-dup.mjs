import { followLines, linesOf } from '../../../../../apps/desktop/src/notes/anchor.ts';
const before = linesOf('# A\n```\ncode a\n```\n# B\n```\ncode b\n```\n');
const after = linesOf('# B\n```\ncode b\n```\n# A\n```\ncode a\n```\n');
// note on A's code fence (line 1) spanning the fence block (1..4)
const notes = [{ l0: 1, l1: 4, key: '```', text: 'about a-code' }];
console.log('A fence note ->', followLines(notes, before, after).map((n) => [n.l0, n.l1]), 'expected [5,8]');
// same with list items
const b2 = linesOf('## A\n- todo\n- x\n## B\n- todo\n- y\n');
const a2 = linesOf('## B\n- todo\n- y\n## A\n- todo\n- x\n');
console.log('A todo note ->', followLines([{ l0: 1, l1: 2, key: '- todo', text: 't' }], b2, a2).map((n) => [n.l0, n.l1]), 'expected [4,5]');
