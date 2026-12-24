import { listArchiveBytes } from '../../../../../packages/core/src/viewer/archive-read.ts';
import { durationWords, mediaLine, mediaRows } from '../../../../../packages/core/src/viewer/media.ts';
import { pdfDateWords } from '../../../../../packages/core/src/viewer/pdf.ts';
import { gzipSync } from 'node:zlib';
import { execSync } from 'node:child_process';
// CRD-01: sweep every second count at tenths; any "60 s" / "60 min" is wrong
const bad = [];
for (let t = 60; t < 90000; t += 0.1) { const w = durationWords(t); if (/ 60 (s|min)$/.test(w)) bad.push([+t.toFixed(1), w]); }
console.log('CRD-01 bad count', bad.length, 'first', bad[0], 'last', bad.at(-1));
// CRD-02
const f={container:'mp3',brand:null,duration:200,durationFrom:'bitrate',fragmented:false,boxes:[],indexFirst:null,tracks:[{kind:'audio',codec:'mp3',codecName:'MP3',codecs:null,channels:2,sampleRate:44100,bits:null}],tags:[],pcm:null};
console.log('CRD-02', mediaLine(f), '|', mediaRows(f, 3200000, true).filter(r=>/length|data rate/.test(r[0])).map(r=>r.join(': ')).join(' | '));
// CRD-03
for (const d of ['D:20250299','D:20250230','D:20251231246099Z','D:20250302180000+25\'00\'']) console.log('CRD-03', d, '->', pdfDateWords(d));
// CRD-04: a real 5 GiB-ish case via a real gzip with patched trailer, and a real concatenation from system gzip semantics
const inflate = async () => { throw new Error('no'); };
const body = Buffer.alloc(100000, 'abc\n'); const gz = gzipSync(body);
const show = async (l, b) => { const r = await listArchiveBytes(new Uint8Array(b), 'a.txt.gz', inflate); console.log('CRD-04', l, 'true', body.length+'', 'listed', r?.entries[0]?.size, 'unpacked', r?.unpacked); };
const w = Buffer.from(gz); w.writeUInt32LE((5*2**30+7)>>>0, w.length-4);
await show('wrapped 5GiB+7', w); await show('joined', Buffer.concat([gz, gzipSync(Buffer.from('hello'))]));
await show('padded', Buffer.concat([gz, Buffer.alloc(1024)])); await show('cut 10 B', gz.subarray(0, gz.length-10));
// CRD-05: real GNU tar output when available
let empty; try { empty = execSync('tar cf - -T /dev/null', {maxBuffer: 1<<20}); } catch { empty = Buffer.alloc(10240); }
console.log('CRD-05 tar bytes', empty.length);
console.log('CRD-05', JSON.stringify(await listArchiveBytes(new Uint8Array(empty), 'empty.tar', inflate)));
