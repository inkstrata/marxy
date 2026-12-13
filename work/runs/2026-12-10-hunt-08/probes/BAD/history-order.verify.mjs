// Verifier P: history.json truncated; the first .bad write fails once, then the disk works. Run from repo root with --experimental-strip-types.
import * as hist from '../../../../../apps/desktop/src/palette/history.ts';
const enc = new TextEncoder();
const orig = enc.encode('{ "version": 1, "opens": [ {"path":"/keep/me.md","at":5} ], "pins": ["/keep/me.md"], "recentRoots": ["/keep"');
const files = new Map([['/data/history.json', orig]]);
let failedOnce = false;
const shell = {
  configPaths: async () => ({ config: '/data', data: '/data' }),
  readFile: async (p) => { if (!files.has(p)) { const e = new Error('nf'); e.code = 'not-found'; throw e; } return files.get(p); },
  writeFileAtomic: async (p, b) => { if (p.includes('.bad-') && !failedOnce) { failedOnce = true; throw new Error('locked once'); } files.set(p, b); },
};
hist.resetPaletteHistoryMirror();
try { await hist.loadPaletteHistory(shell, '/r'); } catch (e) { console.log('load rejected:', e.message); }
hist.trackDocumentOpen('/r/a.md', '/r');
await hist.flushPaletteHistoryFromApp(shell, undefined);
console.log('files:', [...files.keys()].join(', '));
console.log('original bytes still present anywhere:', [...files.values()].some((b) => b === orig));
console.log('history.json now:', new TextDecoder().decode(files.get('/data/history.json')).replace(/\s+/g, ' '));
