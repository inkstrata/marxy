import { searchContent } from '../../../../../packages/core/src/index-model/content-search.ts';
import { summariseLog } from '../../../../../packages/core/src/log/summary.ts';
const files = {
  'cr.txt': 'alpha\rbeta\rneedle here\rdelta\r',
  'mixed.txt': 'a\nb\rc\r\nneedle\nz\r',
  'lf.txt': 'alpha\nbeta\nneedle here\ndelta\n',
};
const reader = (p) => { const b = new TextEncoder().encode(files[p]); return { size: b.length, read: () => b }; };
const out = searchContent(Object.keys(files), 'needle', reader);
for (const h of out.hits) console.log(h.path, 'line', h.line, JSON.stringify(h.preview));
const lg = '2026-01-01 10:00:00 INFO a\r2026-01-01 10:00:01 ERROR b\r2026-01-01 10:00:02 INFO c\r';
console.log(JSON.stringify(summariseLog(lg).counts), summariseLog(lg).notableTotal);
console.log(JSON.stringify(summariseLog(lg.replace(/\r/g,'\n')).counts));
