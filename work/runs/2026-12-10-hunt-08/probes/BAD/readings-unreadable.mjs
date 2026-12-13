// Probe: readings.json is there but the read fails (a lock, a permission): the file is read-only for the session, and Settings says "newer Marxy".
import { PartChoicesFile } from '../../../../../packages/core/src/reading/part-choices.ts';
const writes = [];
const io = {
  dataDirectory: async () => '/data',
  readFile: async () => { const e = new Error('EBUSY: resource busy or locked'); e.code = 'io'; throw e; },
  writeFileAtomic: async (p) => { writes.push(p); },
};
const f = await PartChoicesFile.open(io);
await f.write({ '/r/a.md': { k: 'code' } }, {});
console.log('readOnly:', f.readOnly, '| quarantined:', f.quarantined, '| writes made:', writes.length);
console.log('settings.ts:635 words this "written by a newer Marxy" when readOnly (render/readings-file.ts:147 maps readOnly to newer)');
