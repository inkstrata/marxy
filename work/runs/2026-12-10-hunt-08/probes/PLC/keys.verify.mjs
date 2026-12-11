import { upsertStoredPosition, parsePositionsFile, serializePositionsFile } from '../../../../../packages/core/src/position/storage.ts';
import { fileKey } from '../../../../../packages/core/src/index-model/paths.ts';
console.log(Object.keys(await import('../../../../../packages/core/src/position/storage.ts')));
let env = { version: 1, positions: {} };
env = upsertStoredPosition(env, 'D:/Dev/x.md', { byteOffset: 500, fraction: 0.5, mode: 'rendered' });
env = upsertStoredPosition(env, 'd:/dev/x.md', { byteOffset: 10, fraction: 0, mode: 'rendered' });
console.log(Object.keys(env.positions));
for (const p of ['D:/Dev/x.md', 'd:/dev/x.md', 'D:/Dev/../Dev/x.md', '//?/D:/Dev/x.md', 'D:\\Dev\\x.md']) console.log(JSON.stringify(p), 'fileKey', fileKey(p), 'in store', p in env.positions);
