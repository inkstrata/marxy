import { changesOf } from '../../../../../apps/desktop/src/changes/patch.ts';
const enc = new TextEncoder();
const a = 'one\rtwo  \rthree\rfour\rfive\rsix\rseven\reight\rnine\rten\r';
const b = a.replace('two  ', 'two');
const c = changesOf('/x.txt', enc.encode(a), enc.encode(b));
console.log(JSON.stringify(c?.patch)); console.log(JSON.stringify(c && Object.keys(c)));
const d = changesOf('/x.txt', enc.encode(a.replace(/\r/g,'\n')), enc.encode(b.replace(/\r/g,'\n')));
console.log(JSON.stringify(d?.patch));
