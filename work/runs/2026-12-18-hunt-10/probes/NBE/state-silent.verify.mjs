import { LayoutPersistence } from '../../../../../packages/core/src/layout/persistence.ts';
const files = new Map([['/d/layout.json', new TextEncoder().encode('{not json')]]);
const calls = [];
const io = {
  dataDirectory: async () => '/d',
  readFile: async (p) => { if (!files.has(p)) { const e = new Error('not found'); e.code = 'NotFound'; throw e; } return files.get(p); },
  writeFileAtomic: async (p, b) => { calls.push(p); files.set(p, b); },
};
const warns = []; console.warn = (...a) => warns.push(a.join(' '));
try { await LayoutPersistence.open(io); } catch (e) { console.log('open threw', e.message); }
console.log('writes:', calls.map((p) => p.replace(/\d{6,}/, '<ms>')));
console.log('io has a report/notice hook:', Object.keys(io).filter((k) => /report|say|notice/i.test(k)));
console.log('warns:', warns);
