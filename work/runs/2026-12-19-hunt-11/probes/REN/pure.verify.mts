import { recordOpen, togglePin, moveInSession } from '../../../../../apps/desktop/src/palette/session.ts';
import { effectForOpenDocument } from '../../../../../packages/core/src/position/watch-events.ts';
import { remap } from '../../../../../apps/desktop/src/files/moved.ts';
import { sameFilePath } from '../../../../../packages/core/src/index-model/paths.ts';
const base: any = { mru: [], history: [], historyIndex: -1, readAt: {}, pinned: [], recentRoots: [], currentRoot: null };
console.log('sameFilePath win', sameFilePath('C:\\r\\Notes.md','c:/r/notes.md'));
// REN-01 with backslash spelling too
let s = recordOpen(recordOpen(base,'C:\\r\\Notes.md'),'c:/r/notes.md');
console.log('R1 mru', JSON.stringify(s.mru));
console.log('R1 pin x2', JSON.stringify(togglePin(togglePin(base,'C:/r/Notes.md'),'C:/R/NOTES.md').pinned));
// REN-02: case-only; and the move machinery would handle it if called
console.log('R2 effect', JSON.stringify(effectForOpenDocument([{kind:'renamed',path:'C:/r/readme.md',to:'C:/r/README.md'}],'C:/r/readme.md')));
console.log('R2 remap', remap({from:'C:/r/readme.md',to:'C:/r/README.md'} as any,'C:/r/readme.md'));
// REN-04: folder event vs open file; and the move if it were called
console.log('R4 effect', JSON.stringify(effectForOpenDocument([{kind:'renamed',path:'C:/r/dir',to:'C:/r/dir2'}],'C:/r/dir/a.md')));
const pinned = moveInSession({...base,mru:['C:/r/dir/a.md'],pinned:['C:/r/dir/a.md']},{from:'C:/r/dir',to:'C:/r/dir2',folder:true} as any);
console.log('R4 if called', JSON.stringify(pinned.pinned));
