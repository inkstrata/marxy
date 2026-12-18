import { readTyped } from '../../../../../apps/desktop/src/explorer/model.ts';
import { appendRoot, parseCollection } from '../../../../../packages/core/src/index-model/collection.ts';
for (const t of ['C://','C:\\\\','C:/','C:\\','C:/Users/me/']) console.log('typed', JSON.stringify(t), JSON.stringify(readTyped(t,'C:\\Users\\me')));
const ctx = { home: 'C:/Users/me' };
let b = new Uint8Array(0);
for (const p of ['C:/Users/me/Notes','C:/Users/me/notes','C:/Users/me/Notes.','C:/Users/me/Notes/']) b = appendRoot(b, p, ctx);
console.log(parseCollection(b, ctx).collection.roots.map(r => r.path));
