import { mediaLine, durationWords } from 'file:///D:/Dev/marxy-wt/hunt-09/packages/core/src/viewer/media.ts';
import { sizeWords as coreSizeWords } from 'file:///D:/Dev/marxy-wt/hunt-09/packages/core/src/viewer/bytes.ts';
import { sizeWords as leftSize } from 'file:///D:/Dev/marxy-wt/hunt-09/apps/desktop/src/left/versions-model.ts';
import { sizeWords as frameSize } from 'file:///D:/Dev/marxy-wt/hunt-09/apps/desktop/src/frame/model/versions.ts';
import { shortSize } from 'file:///D:/Dev/marxy-wt/hunt-09/packages/core/src/viewer/archive.ts';
const video = (o) => ({ container: 'mp4', duration: 10, durationFrom: 'header', tracks: [{ kind: 'video', codecName: 'h264', width: 320, height: 240, frameRate: o.fr, frameRateAverage: o.avg, frames: o.frames ?? 10 }], ...o.extra });
const vid = (fr, avg, frames) => ({ container: 'mp4', duration: 10, tracks: [{ kind: 'video', codecName: 'h264', width: 320, height: 240, frameRate: fr, frameRateAverage: avg, frames }] });
for (const [fr, avg] of [[1, false], [1, true], [0.4, true], [0.5, true], [24, true]]) {
  console.log('mediaLine fps', fr, 'avg', avg, '=>', mediaLine(vid(fr, avg, 240)));
}
console.log('mediaLine 1 frame, rate 1 =>', mediaLine(vid(1, false, 1)));
for (const n of [1048550, 1048575, 1048524, 1023, 1024, 1]) {
  console.log('bytes', n, '| core:', coreSizeWords(n), '| left:', leftSize(n), '| frame:', frameSize(n), '| archive:', shortSize(n));
}
console.log('durationWords sanity', durationWords(59.96), durationWords(3599.6));
