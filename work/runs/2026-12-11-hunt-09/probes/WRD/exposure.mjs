import { readExif } from 'file:///D:/Dev/marxy-wt/hunt-09/packages/core/src/viewer/image-facts.ts';
function tiff(num, den) {
  const b = new Uint8Array(70);
  const v = new DataView(b.buffer);
  b[0] = 0x49; b[1] = 0x49; v.setUint16(2, 42, true); v.setUint32(4, 8, true);
  v.setUint16(8, 1, true);
  v.setUint16(10, 0x8769, true); v.setUint16(12, 4, true); v.setUint32(14, 1, true); v.setUint32(18, 26, true);
  v.setUint32(22, 0, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 0x829a, true); v.setUint16(30, 5, true); v.setUint32(32, 1, true); v.setUint32(36, 44, true);
  v.setUint32(40, 0, true);
  v.setUint32(44, num, true); v.setUint32(48, den, true);
  return b;
}
for (const [n, d] of [[1, 125], [4, 5], [3, 5], [1, 2], [2, 3], [3, 4], [1, 1], [6, 5]]) {
  const r = readExif(tiff(n, d), 0);
  console.log(`exposure ${n}/${d} = ${(n / d).toFixed(3)} s =>`, r.exif?.exposure ?? '(none)');
}
