import { appendRoot, parseCollection } from '../../../../../packages/core/src/index-model/collection.ts';
const ctx = { home: 'C:/Users/me' };
let b = new Uint8Array(0);
b = appendRoot(b, 'C:/Users/me/Notes', ctx);
b = appendRoot(b, 'C:/Users/me/notes', ctx);   // typed in Go to folder with another case, then +
b = appendRoot(b, 'C:/Users/me/Notes.', ctx);  // trailing dot: Windows opens the same folder
console.log(parseCollection(b, ctx).collection.roots.map(r => r.path));
// the own-folder guard of commands/collection.ts addRoot (line 52-53), same comparison:
const own = ['C:/Users/me/AppData/Roaming/Marxy'];
for (const typed of ['C:/Users/me/AppData/Roaming/Marxy','C:/Users/me/AppData/Roaming/marxy','C:/Users/me/AppData/Roaming/Marxy.','C:/users/me/appdata/roaming']) {
  const root = typed; console.log(typed, own.some(d => d === root || d.startsWith(root.endsWith('/') ? root : root + '/')) ? 'refused' : 'ADDED');
}
