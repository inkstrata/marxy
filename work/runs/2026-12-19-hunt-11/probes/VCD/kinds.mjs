import { archiveSizes } from '../../../../../packages/core/src/viewer/archive-sizes.ts';
const entries = Array.from({ length: 12 }, (_, i) => ({ kind: 'file', path: `f${i}`, size: i === 0 ? 100 : 90, packed: null, index: i }));
const z = archiveSizes({ entries }, (e) => 'k' + e.index, { kids: new Map(), dir: true, size: 0, files: 0, path: '', name: '' });
const top = z.kinds[0].bytes;
console.log(z.kinds.map((k) => `${k.kind} ${k.bytes} share=${(k.bytes / top).toFixed(2)}`).join('\n'));
