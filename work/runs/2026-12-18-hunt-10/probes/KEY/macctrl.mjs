import { chordMatches } from 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/src/palette/commands.ts';
const ev = (o) => ({ key: 'd', metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...o });
console.log('mac  d      ', chordMatches(ev({}), 'd', true));
console.log('mac  Ctrl+d ', chordMatches(ev({ ctrlKey: true }), 'd', true));
console.log('mac  Ctrl+Cmd+s vs Mod+S', chordMatches(ev({ key: 's', ctrlKey: true, metaKey: true }), 'Mod+S', true));
console.log('win  Ctrl+d vs d', chordMatches(ev({ ctrlKey: true }), 'd', false));
