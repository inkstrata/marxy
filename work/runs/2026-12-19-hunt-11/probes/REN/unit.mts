import { recordOpen, togglePin, markRead, moveInSession } from '../../../../../apps/desktop/src/palette/session.ts';
import { effectForOpenDocument } from '../../../../../packages/core/src/position/watch-events.ts';
import { remap, remapList } from '../../../../../apps/desktop/src/files/moved.ts';
const base: any = { mru: [], history: [], historyIndex: -1, readAt: {}, pinned: [], recentRoots: [], currentRoot: null };
let s = recordOpen(base, 'C:/r/Notes.md');
s = recordOpen(s, 'c:/r/notes.md');
console.log('MRU after two spellings', JSON.stringify(s.mru));
let p = togglePin(togglePin(base, 'C:/r/Notes.md'), 'c:/r/notes.md');
console.log('pin toggled twice, two spellings', JSON.stringify(p.pinned));
console.log('case-only rename effect (windows)', JSON.stringify(effectForOpenDocument([{kind:'renamed',path:'C:/r/a.md',to:'C:/r/A.md'}],'C:/r/a.md')));
console.log('case-only rename effect (mac path)', JSON.stringify(effectForOpenDocument([{kind:'renamed',path:'/r/a.md',to:'/r/A.md'}],'/r/a.md')));
// folder rename: event for folder does nothing for open file
console.log('folder rename effect', JSON.stringify(effectForOpenDocument([{kind:'renamed',path:'/r/dir',to:'/r/dir2'}],'/r/dir/a.md')));
// mixed spelling: backslash entries
const m = { from: 'C:\\r\\old', to: 'C:\\r\\new', folder: true };
console.log('remap backslash', remap(m, 'C:\\r\\old\\a.md'), remap(m,'c:/r/OLD/a.md'));
console.log('remapList dup', JSON.stringify(remapList(['C:/r/x.md','C:/r/y.md'], {from:'C:/r/y.md',to:'c:/r/X.md',folder:false})));
