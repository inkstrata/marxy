import { rasterPixels } from '../../../../../apps/desktop/src/explorer/picture-gate.ts';
const jpg = (pre, sof, w, h) => Uint8Array.from([0xff,0xd8, ...pre, 0xff, sof, 0,17, 8, h>>8,h&255, w>>8,w&255, 3,1,0x22,0,2,0x11,1,3,0x11,1, 0,0,0,0]);
const app0 = [0xff,0xe0,0,4,0,0];
console.log('baseline 8000x8000', rasterPixels(jpg(app0, 0xc0, 8000, 8000)));
console.log('progressive', rasterPixels(jpg(app0, 0xc2, 8000, 8000)));
console.log('fill FF before marker', rasterPixels(jpg([0xff, ...app0], 0xc0, 8000, 8000)));
console.log('SOF5 hierarchical', rasterPixels(jpg(app0, 0xc5, 8000, 8000)));
console.log('SOF15', rasterPixels(jpg(app0, 0xcf, 8000, 8000)));
// JPEG height 0 (DNL) 
console.log('height 0', rasterPixels(jpg(app0, 0xc0, 65535, 0)));
// exactly 64 MP
const png = (w,h)=>{const b=new Uint8Array(33);b.set([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,13,0x49,0x48,0x44,0x52]);const v=new DataView(b.buffer);v.setUint32(16,w);v.setUint32(20,h);return b};
console.log('png 8000x8000', rasterPixels(png(8000,8000)), 'png 30000x30000', rasterPixels(png(30000,30000)));
