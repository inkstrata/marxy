import { sectionRows } from '../../../../../apps/desktop/src/left/doc-model.ts';
const h=(text,level,start)=>({text,level,start,end:start+10,words:5});
const rows=sectionRows([h('Notes',1,0),h('Notes',1,20),h('Notes 2',1,40),h('Plan',1,60),h('Plan',2,80)]);
console.log(rows.map(r=>r.key+'@'+r.start).join(' '));
const rows2=sectionRows([h('Notes',2,0),h('Notes',2,20),h('Notes',2,40)]);
console.log(rows2.map(r=>r.key).join(' '));
