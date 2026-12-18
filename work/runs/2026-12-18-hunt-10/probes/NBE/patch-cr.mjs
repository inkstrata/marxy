import { changesOf } from '../../../../../apps/desktop/src/changes/patch.ts';
const e = (s) => new TextEncoder().encode(s);
const old = 'a\rb\rc\rd\re\r', nw = 'a\rb\rC\rd\re\r';
const c = changesOf('/x.txt', e(old), e(nw));
console.log(JSON.stringify({ places: c?.places, added: c?.added, removed: c?.removed, lines: c?.lines }));
const c2 = changesOf('/x.txt', e(old.replace(/\r/g, '\n')), e(nw.replace(/\r/g, '\n')));
console.log(JSON.stringify({ places: c2?.places, added: c2?.added, removed: c2?.removed, lines: c2?.lines }));
