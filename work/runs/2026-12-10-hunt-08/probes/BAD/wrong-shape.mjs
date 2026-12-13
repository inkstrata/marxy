// Probe: valid JSON, right "version", a container of the wrong shape. Is it set aside (.bad) before the next write replaces it?
// Run from apps/desktop: node --experimental-strip-types ../../work/runs/2026-12-10-hunt-08/probes/BAD/wrong-shape.mjs
import { PositionPersistence } from '../../../../../packages/core/src/position/persistence.ts';
import { LayoutPersistence } from '../../../../../packages/core/src/layout/persistence.ts';
import { FramePersistence } from '../../../../../packages/core/src/layout/frame-storage.ts';
import { PartChoicesFile } from '../../../../../packages/core/src/reading/part-choices.ts';
import { loadTrust } from '../../../../../apps/desktop/src/trust/trust.ts';
import * as hist from '../../../../../apps/desktop/src/palette/history.ts';
const enc = (s) => new TextEncoder().encode(s);
const dec = (b) => new TextDecoder().decode(b);
function mkio(files) {
  return {
    dataDirectory: async () => '/data',
    readFile: async (p) => { if (!files.has(p)) { const e = new Error('nf'); e.code = 'not-found'; throw e; } return files.get(p); },
    readHead: async (p, n) => files.get(p).slice(0, n),
    writeFileAtomic: async (p, b) => { files.set(p, b); },
    configPaths: async () => ({ config: '/data', data: '/data' }),
  };
}
const entry = { byteOffset: 5, fraction: 0.5, mode: 'rendered', at: 1 };
const cases = [
  ['positions', 'positions.json', { version: 1, positions: [entry, entry] }, async (io) => { const p = await PositionPersistence.open(io); p.note('/r/a.md', { path: '/r/a.md', byteOffset: 1, fraction: 0, mode: 'rendered' }); await p.flush(); }],
  ['layout', 'layout.json', { version: 1, columns: { 0: { path: '/r/a.md', mode: 'rendered' }, 1: { path: '/r/b.md', mode: 'source' } }, ratio: 0.5, focused: 0, tabs: ['/r/a.md', '/r/b.md'] }, async (io) => { const p = await LayoutPersistence.open(io); p.note({ version: 1, columns: [], ratio: 0.5, focused: 0, tabs: [] }); await p.flush(); }],
  ['frame', 'frame.json', { version: 1, frame: [{ sets: [{ name: 'Work', tabs: ['/r/a.md'], shown: ['/r/a.md'] }] }] }, async (io) => { const p = await FramePersistence.open(io); await p.write({ ...p.saved(), folded: true }); }],
  ['readings', 'readings.json', { version: 1, parts: [] , colour: '/r/a.js' }, async (io) => { const p = await PartChoicesFile.open(io); await p.write({}, {}); }],
  ['trust', 'trust.json', { version: 1, documents: [{ html: true, at: 1 }] }, async (io) => { const s = await loadTrust(io); await s.grant('/r/a.html', { html: true }); }],
  ['history', 'history.json', { version: 1, opens: { a: { path: '/r/a.md', at: 1 }, b: { path: '/r/b.md', at: 2 } }, pins: '/r/a.md', recentRoots: ['/r'] }, async (io) => { hist.resetPaletteHistoryMirror(); await hist.loadPaletteHistory(io, '/r'); hist.trackDocumentOpen('/r/c.md', '/r'); await hist.flushPaletteHistoryFromApp(io, undefined); }],
];
for (const [name, file, content, run] of cases) {
  const files = new Map([[`/data/${file}`, enc(JSON.stringify(content))]]);
  await run(mkio(files));
  const aside = [...files.keys()].filter((k) => k.includes('.bad-'));
  console.log(`${name}: set aside=${aside.length > 0} | file now: ${dec(files.get(`/data/${file}`)).replace(/\s+/g, ' ').slice(0, 110)}`);
}
