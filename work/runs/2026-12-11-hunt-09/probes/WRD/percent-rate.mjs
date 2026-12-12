import { percent } from 'file:///D:/Dev/marxy-wt/hunt-09/packages/core/src/viewer/image.ts';
import { mediaLine } from 'file:///D:/Dev/marxy-wt/hunt-09/packages/core/src/viewer/media.ts';
for (const z of [0.9951, 0.996, 1.004, 0.004, 0.0049]) console.log('zoom', z, '=>', percent(z));
const f = { container: 'mp4', duration: 10, tracks: [{ kind: 'audio', codecName: 'aac', channels: 2, sampleRate: 44100, bits: null }] };
console.log('mediaLine audio only =>', mediaLine(f));
