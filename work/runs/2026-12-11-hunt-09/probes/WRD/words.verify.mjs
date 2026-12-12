import { mediaLine, cannotPlayWords } from '../../../../../packages/core/src/viewer/media.ts';
import { sizeWords as left } from '../../../../../apps/desktop/src/left/versions-model.ts';
import { sizeWords as frame } from '../../../../../apps/desktop/src/frame/model/versions.ts';
import { readExif } from '../../../../../packages/core/src/viewer/image-facts.ts';
import * as ifx from '../../../../../packages/core/src/viewer/image-facts.ts';
const f = (fr, avg) => ({ container: 'mp4', duration: 10, durationFrom: 'header', tracks: [{ kind: 'video', codecName: 'h264', width: 320, height: 240, frameRate: fr, frameRateAverage: avg, frames: 10 }] });
console.log('line 1fps   :', mediaLine(f(1, false)));
console.log('line 0.4avg :', mediaLine(f(0.4, true)));
console.log('cannotPlay 1:', cannotPlayWords(f(1, false)));
for (const n of [1047551, 1047552, 1048575, 1048576]) console.log('size', n, left(n), '|', frame(n));
// exposure: TIFF little-endian with Exif IFD
function tiff(num, den) {
  const b = new Uint8Array(64); const v = new DataView(b.buffer);
  b.set([0x49,0x49,0x2a,0]); v.setUint32(4, 8, true);
  v.setUint16(8, 1, true); v.setUint16(10, 0x8769, true); v.setUint16(12, 4, true); v.setUint32(14, 1, true); v.setUint32(18, 26, true); v.setUint32(22, 0, true);
  v.setUint16(26, 1, true); v.setUint16(28, 0x829a, true); v.setUint16(30, 5, true); v.setUint32(32, 1, true); v.setUint32(36, 44, true); v.setUint32(40, 0, true);
  v.setUint32(44, num, true); v.setUint32(48, den, true); return b;
}
console.log(Object.keys(ifx).join(','));
for (const [n, d] of [[3,5],[2,3],[4,5],[1,125],[1,2]]) { try { console.log(`${n}/${d}`, JSON.stringify(readExif(tiff(n, d)))); } catch (e) { console.log('err', e.message); } }
