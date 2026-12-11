// Probe: a state file that does not parse, and the .bad copy cannot be written (or a later step fails).
// Run from apps/desktop: node --experimental-strip-types <this file>
import { PositionPersistence } from '../../../../../packages/core/src/position/persistence.ts';
import { LayoutPersistence } from '../../../../../packages/core/src/layout/persistence.ts';
import { FramePersistence } from '../../../../../packages/core/src/layout/frame-storage.ts';
import { PartChoicesFile } from '../../../../../packages/core/src/reading/part-choices.ts';
import { loadTrust } from '../../../../../apps/desktop/src/trust/trust.ts';
import * as hist from '../../../../../apps/desktop/src/palette/history.ts';

const enc = (s) => new TextEncoder().encode(s);
function mkio(files, { failBad = false, failMain = false } = {}) {
  const writes = [];
  const io = {
    dataDirectory: async () => '/data',
    readFile: async (p) => { if (!files.has(p)) { const e = new Error('nf'); e.code = 'not-found'; throw e; } return files.get(p); },
    readHead: async (p, n) => { if (!files.has(p)) { const e = new Error('nf'); e.code = 'not-found'; throw e; } return files.get(p).slice(0, n); },
    writeFileAtomic: async (p, b) => {
      writes.push(p);
      if (failBad && p.includes('.bad-')) throw new Error('disk full');
      if (failMain && !p.includes('.bad-')) throw new Error('refused: read-only');
      files.set(p, b);
    },
    configPaths: async () => ({ config: '/data', data: '/data' }),
  };
  return { io, writes };
}
const bad = enc('{ "version": 1, "positions": {');
const show = (files) => [...files.keys()].join(', ');
for (const [name, file, open] of [
  ['positions', 'positions.json', (io) => PositionPersistence.open(io)],
  ['layout', 'layout.json', (io) => LayoutPersistence.open(io)],
  ['frame', 'frame.json', (io) => FramePersistence.open(io)],
  ['readings', 'readings.json', (io) => PartChoicesFile.open(io)],
  ['trust', 'trust.json', (io) => loadTrust(io)],
]) {
  for (const mode of ['failBad', 'failMain']) {
    const files = new Map([[`/data/${file}`, bad]]);
    const { io } = mkio(files, { [mode]: true });
    let r;
    try { r = await open(io); r = 'opened'; } catch (e) { r = `REJECTED ${e.message}`; }
    console.log(name, mode, '->', r, '| files:', show(files), '| original intact:', files.get(`/data/${file}`) === bad);
  }
}
// history
for (const mode of ['failBad', 'failMain']) {
  hist.resetPaletteHistoryMirror();
  const files = new Map([['/data/history.json', bad]]);
  const { io, writes } = mkio(files, { [mode]: true });
  try { await hist.loadPaletteHistory(io, '/r'); console.log('history', mode, 'loaded'); } catch (e) { console.log('history', mode, 'REJECTED', e.message); }
  hist.trackDocumentOpen('/r/a.md', '/r');
  files.set('/data/history.json', files.get('/data/history.json'));
  const io2 = mkio(files, {}).io; // write path works now (transient failure over)
  await hist.flushPaletteHistoryFromApp(io2, undefined).catch((e) => console.log('flush err', e.message));
  console.log('history after flush: files', show(files), '| main now:', new TextDecoder().decode(files.get('/data/history.json')).slice(0, 60).replace(/\s+/g, ' '));
}
